-- =============================================================================
-- Atlas AI — Migration 0002
-- Moteur d'agents asynchrone : registre d'exécution, idempotence, temps réel
--
-- ADDITIVE et REJOUABLE. Aucun `drop table`, aucune colonne existante modifiée.
--
-- Pourquoi ce moteur : jusqu'ici la réponse d'un agent était produite dans la
-- requête HTTP de l'utilisateur (`fetch` bloquant vers n8n). Un workflow qui
-- appelle un LLM prend 5 à 30 secondes : l'utilisateur attendait, et la requête
-- dépassait le timeout d'exécution de la plupart des hébergeurs.
--
-- Le déclenchement et la réponse sont désormais dissociés :
--   1. Atlas crée un `agent_run` et poste vers n8n, puis rend la main.
--   2. n8n travaille, puis rappelle `/api/webhooks/n8n`.
--   3. L'écriture déclenche le temps réel, l'interface se met à jour seule.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Registre d'exécution des agents
--
-- Une ligne par tour d'agent. Sert à trois choses :
--   - suivre l'état d'un travail en cours (l'UI affiche « l'agent réfléchit ») ;
--   - déboguer un agent qui ne répond pas (entrée, sortie, erreur conservées) ;
--   - mesurer la consommation par client (modèle, tokens, coût).
--
-- `trigger` et `status` sont en `text` + CHECK plutôt qu'en `enum` : de
-- nouveaux déclencheurs (planification, e-mail entrant, délégation) sont
-- attendus, et `alter type ... add value` ne s'exécute pas dans une
-- transaction, ce qui rendrait chaque migration plus fragile. Les enums restent
-- utilisés là où le domaine est stable (`tag_tone`, `chat_role`).
-- -----------------------------------------------------------------------------
create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  agent_slug text not null,

  trigger text not null default 'chat'
    check (trigger in ('chat', 'task', 'delegation', 'schedule', 'system')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'failed', 'cancelled')),

  -- Utilisateur à l'origine du tour. Null quand l'agent est déclenché par le
  -- système (planification) ou par un autre agent (délégation).
  requested_by uuid references auth.users (id) on delete set null,

  input jsonb not null default '{}'::jsonb,
  output jsonb,
  error text,

  -- Consommation. `numeric` et non `float` : on additionne de la monnaie.
  model text,
  tokens_in integer,
  tokens_out integer,
  cost_usd numeric(12, 6),

  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agent_runs_organisation_idx
  on public.agent_runs (organisation_id, created_at desc);
create index if not exists agent_runs_open_idx
  on public.agent_runs (organisation_id, agent_slug, status)
  where status in ('queued', 'running');

drop trigger if exists agent_runs_touch on public.agent_runs;
create trigger agent_runs_touch
  before update on public.agent_runs
  for each row execute function public.touch_updated_at();

alter table public.agent_runs enable row level security;

-- Lecture : les membres de l'organisation, pour afficher l'état d'avancement.
drop policy if exists agent_runs_select on public.agent_runs;
create policy agent_runs_select on public.agent_runs
  for select using (organisation_id in (select public.current_organisation_ids()));

-- Aucune policy d'écriture : les runs sont créés et clôturés côté serveur avec
-- la clé `service_role`. Un client ne peut donc pas forger une exécution ni
-- s'attribuer un résultat.

-- -----------------------------------------------------------------------------
-- 2. Idempotence des webhooks entrants
--
-- n8n réessaie un appel qui a échoué au niveau réseau. Sans déduplication, une
-- réponse d'agent serait insérée deux fois dans la conversation. Chaque
-- événement porte un identifiant unique ; le second passage est ignoré.
-- -----------------------------------------------------------------------------
create table if not exists public.webhook_events (
  event_id text primary key,
  source text not null default 'n8n',
  kind text not null,
  organisation_id uuid references public.organisations (id) on delete cascade,
  received_at timestamptz not null default now()
);

create index if not exists webhook_events_received_idx
  on public.webhook_events (received_at desc);

alter table public.webhook_events enable row level security;
-- Aucune policy : table d'infrastructure, accessible au seul `service_role`.

-- -----------------------------------------------------------------------------
-- 3. Rattachement d'un message à son exécution (additif, nullable)
-- -----------------------------------------------------------------------------
alter table public.chat_messages
  add column if not exists run_id uuid references public.agent_runs (id) on delete set null;

-- -----------------------------------------------------------------------------
-- 4. Temps réel
--
-- Les tables ajoutées à la publication `supabase_realtime` diffusent leurs
-- changements aux clients abonnés. La RLS continue de s'appliquer : un client
-- ne reçoit que les lignes de ses propres organisations.
--
-- `replica identity full` : sans elle, un UPDATE ne transporte que les colonnes
-- modifiées, ce qui empêche Supabase d'évaluer la policy RLS sur la ligne et
-- fait silencieusement disparaître l'événement.
-- -----------------------------------------------------------------------------
do $$
declare
  target_table text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  foreach target_table in array array['chat_messages', 'agent_runs', 'activities', 'agents']
  loop
    execute format('alter table public.%I replica identity full;', target_table);

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = target_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I;', target_table);
    end if;
  end loop;
end$$;

-- -----------------------------------------------------------------------------
-- 5. Clôture d'une exécution — utilitaire appelé par le webhook entrant
--
-- Regroupe en une transaction : mise à jour du run, insertion éventuelle du
-- message de l'agent, et trace dans le journal d'activité. Évite qu'une panne
-- entre deux écritures laisse une conversation incohérente.
--
-- Exécutée avec `service_role` (la route webhook), donc hors RLS. Elle vérifie
-- elle-même que le run existe et qu'il n'est pas déjà clôturé.
-- -----------------------------------------------------------------------------
create or replace function public.complete_agent_run(
  p_run_id uuid,
  p_reply text default null,
  p_output jsonb default null,
  p_model text default null,
  p_tokens_in integer default null,
  p_tokens_out integer default null,
  p_cost_usd numeric default null,
  p_activity text default null,
  p_activity_tone public.tag_tone default 'blue'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_run public.agent_runs%rowtype;
  v_message_id uuid;
begin
  select * into v_run from public.agent_runs where id = p_run_id for update;

  if not found then
    raise exception 'RUN_NOT_FOUND';
  end if;

  if v_run.status in ('succeeded', 'failed', 'cancelled') then
    -- Déjà clôturé : appel en double, on ne réécrit rien.
    return null;
  end if;

  update public.agent_runs
  set status      = 'succeeded',
      output      = coalesce(p_output, output),
      model       = coalesce(p_model, model),
      tokens_in   = coalesce(p_tokens_in, tokens_in),
      tokens_out  = coalesce(p_tokens_out, tokens_out),
      cost_usd    = coalesce(p_cost_usd, cost_usd),
      finished_at = now()
  where id = p_run_id;

  -- Message de l'agent, uniquement si le tour vient d'une conversation.
  if p_reply is not null and btrim(p_reply) <> '' and v_run.requested_by is not null then
    insert into public.chat_messages (
      organisation_id, user_id, agent_slug, role, content, run_id
    )
    values (
      v_run.organisation_id, v_run.requested_by, v_run.agent_slug,
      'assistant', btrim(p_reply), p_run_id
    )
    returning id into v_message_id;
  end if;

  if p_activity is not null and btrim(p_activity) <> '' then
    insert into public.activities (organisation_id, agent_slug, message, tone)
    values (v_run.organisation_id, v_run.agent_slug, btrim(p_activity), p_activity_tone);
  end if;

  return v_message_id;
end;
$$;

revoke all on function public.complete_agent_run(
  uuid, text, jsonb, text, integer, integer, numeric, text, public.tag_tone
) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 6. Échec d'une exécution
-- -----------------------------------------------------------------------------
create or replace function public.fail_agent_run(
  p_run_id uuid,
  p_error text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.agent_runs
  set status      = 'failed',
      error       = left(coalesce(p_error, 'Erreur inconnue'), 2000),
      finished_at = now()
  where id = p_run_id
    and status not in ('succeeded', 'failed', 'cancelled');
end;
$$;

revoke all on function public.fail_agent_run(uuid, text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7. Reprise : les exécutions abandonnées ne restent pas « en cours »
--
-- Si n8n ne rappelle jamais (workflow en erreur, instance arrêtée), un run
-- resterait indéfiniment `queued` et l'interface afficherait « l'agent
-- réfléchit » pour toujours. Cette fonction clôt les runs trop anciens ; elle
-- est appelée à la lecture d'une conversation.
-- -----------------------------------------------------------------------------
create or replace function public.expire_stale_agent_runs(
  p_organisation_id uuid,
  p_older_than interval default '5 minutes'
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if p_organisation_id not in (select public.current_organisation_ids()) then
    raise exception 'FORBIDDEN';
  end if;

  update public.agent_runs
  set status      = 'failed',
      error       = 'Aucune réponse du moteur dans le délai imparti.',
      finished_at = now()
  where organisation_id = p_organisation_id
    and status in ('queued', 'running')
    and created_at < now() - p_older_than;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.expire_stale_agent_runs(uuid, interval) from public;
grant execute on function public.expire_stale_agent_runs(uuid, interval) to authenticated;
