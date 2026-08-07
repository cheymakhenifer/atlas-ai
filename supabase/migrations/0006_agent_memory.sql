-- =============================================================================
-- Atlas AI — Migration 0006
-- Mémoire persistante des agents
--
-- ADDITIVE et REJOUABLE. Aucun `drop table`, aucune colonne existante modifiée.
--
-- Sans mémoire, chaque conversation repart de zéro : l'agent ne connaît que les
-- 20 derniers messages du fil courant. Il ne sait ni qui sont les clients, ni
-- ce qui a été décidé le mois dernier, ni comment le dirigeant travaille.
-- C'est ce qui sépare un chatbot d'un salarié.
--
-- CHOIX ASSUMÉ : pas de recherche vectorielle en V1.
-- La récupération se fait par importance puis récence. Une recherche sémantique
-- (`pgvector`) serait plus fine, mais imposerait un appel d'embedding — donc un
-- coût et une latence — à chaque message ET à chaque souvenir écrit. La table
-- est conçue pour accueillir une colonne `embedding` plus tard sans rien casser.
-- =============================================================================

create table if not exists public.agent_memories (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,

  -- `organisation` : su de tous les agents (« notre plus gros client est X »).
  -- `agent`        : propre à un agent (« le dirigeant veut des réponses
  --                  courtes du juridique »).
  scope text not null default 'organisation' check (scope in ('organisation', 'agent')),
  agent_slug text,

  kind text not null default 'fact'
    check (kind in ('fact', 'preference', 'decision', 'summary', 'contact')),

  content text not null check (btrim(content) <> ''),

  -- 1 = anecdotique, 5 = structurant. Détermine ce qui remonte dans le
  -- contexte quand la place est limitée.
  importance smallint not null default 3 check (importance between 1 and 5),

  -- Traçabilité : d'où vient ce souvenir, et qui l'a produit.
  source text not null default 'agent' check (source in ('agent', 'user', 'system')),
  source_run_id uuid references public.agent_runs (id) on delete set null,

  -- Certaines informations ne valent que pour un temps (« en déplacement
  -- jusqu'au 12 »). Un souvenir périmé n'est plus injecté.
  expires_at timestamptz,

  -- Déduplication : un agent qui réapprend la même chose ne crée pas de doublon.
  content_hash text not null,

  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (organisation_id, content_hash)
);

create index if not exists agent_memories_lookup_idx
  on public.agent_memories (organisation_id, importance desc, created_at desc);
create index if not exists agent_memories_agent_idx
  on public.agent_memories (organisation_id, agent_slug);

drop trigger if exists agent_memories_touch on public.agent_memories;
create trigger agent_memories_touch
  before update on public.agent_memories
  for each row execute function public.touch_updated_at();

alter table public.agent_memories enable row level security;

-- Lecture : tout membre. Le dirigeant doit pouvoir consulter ce que ses agents
-- savent de son entreprise — c'est une question de confiance, pas de confort.
drop policy if exists agent_memories_select on public.agent_memories;
create policy agent_memories_select on public.agent_memories
  for select using (organisation_id in (select public.current_organisation_ids()));

-- Suppression : administrateurs. Le droit à l'oubli reste humain.
drop policy if exists agent_memories_delete on public.agent_memories;
create policy agent_memories_delete on public.agent_memories
  for delete using (public.is_organisation_admin(organisation_id));

-- Écriture : `service_role` uniquement (les agents, via le webhook).

-- -----------------------------------------------------------------------------
-- Mémoriser
--
-- Le hachage du contenu normalisé sert de clé de déduplication : réapprendre
-- une information connue met à jour son importance plutôt que d'empiler des
-- lignes quasi identiques qui pollueraient le contexte.
-- -----------------------------------------------------------------------------
create or replace function public.remember(
  p_organisation_id uuid,
  p_content text,
  p_kind text default 'fact',
  p_scope text default 'organisation',
  p_agent_slug text default null,
  p_importance smallint default 3,
  p_expires_at timestamptz default null,
  p_source_run_id uuid default null
)
returns public.agent_memories
language plpgsql
security definer
set search_path = public
as $$
declare
  v_content   text := btrim(coalesce(p_content, ''));
  v_hash      text;
  v_count     integer;
  v_memory    public.agent_memories%rowtype;
begin
  if v_content = '' then
    raise exception 'CONTENT_REQUIRED';
  end if;

  if length(v_content) > 2000 then
    raise exception 'CONTENT_TOO_LONG';
  end if;

  -- Plafond par organisation : une mémoire qui enfle sans fin coûte cher à
  -- injecter et finit par noyer l'important.
  select count(*) into v_count
  from public.agent_memories
  where organisation_id = p_organisation_id;

  if v_count >= 500 then
    raise exception 'MEMORY_FULL';
  end if;

  -- Normalisation avant hachage : casse et espaces ne créent pas de doublon.
  --
  -- `md5` et non `digest(…, 'sha256')` : `digest` vient de pgcrypto, que
  -- Supabase installe dans le schéma `extensions`. Avec `search_path = public`
  -- figé (indispensable pour un `security definer`), l'appel échouerait à
  -- l'exécution. `md5` est natif de PostgreSQL, donc toujours résoluble. Il
  -- s'agit de déduplication, pas de cryptographie : la résistance aux
  -- collisions n'a aucun enjeu de sécurité ici.
  v_hash := md5(lower(regexp_replace(v_content, '\s+', ' ', 'g')));

  insert into public.agent_memories (
    organisation_id, scope, agent_slug, kind, content,
    importance, source, source_run_id, expires_at, content_hash
  )
  values (
    p_organisation_id,
    case when p_scope in ('organisation', 'agent') then p_scope else 'organisation' end,
    nullif(btrim(coalesce(p_agent_slug, '')), ''),
    case when p_kind in ('fact', 'preference', 'decision', 'summary', 'contact')
         then p_kind else 'fact' end,
    v_content,
    greatest(1, least(5, coalesce(p_importance, 3))),
    'agent',
    p_source_run_id,
    p_expires_at,
    v_hash
  )
  on conflict (organisation_id, content_hash) do update
    set importance = greatest(public.agent_memories.importance, excluded.importance),
        expires_at = excluded.expires_at,
        updated_at = now()
  returning * into v_memory;

  return v_memory;
end;
$$;

revoke all on function public.remember(
  uuid, text, text, text, text, smallint, timestamptz, uuid
) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Récupérer le contexte mémoire d'un agent
--
-- Renvoie les souvenirs partagés de l'organisation ET ceux propres à l'agent,
-- non périmés, triés par importance puis récence.
--
-- `security definer` + contrôle d'appartenance explicite : utilisable aussi
-- bien par le moteur (service_role) que par l'application.
-- -----------------------------------------------------------------------------
create or replace function public.recall(
  p_organisation_id uuid,
  p_agent_slug text default null,
  p_limit integer default 30
)
returns setof public.agent_memories
language sql
security definer
set search_path = public
stable
as $$
  select *
  from public.agent_memories
  where organisation_id = p_organisation_id
    and (expires_at is null or expires_at > now())
    and (scope = 'organisation' or agent_slug is not distinct from p_agent_slug)
  order by importance desc, created_at desc
  limit greatest(1, least(100, coalesce(p_limit, 30)));
$$;

revoke all on function public.recall(uuid, text, integer) from public, anon;

-- -----------------------------------------------------------------------------
-- Temps réel : la page mémoire se met à jour quand un agent apprend.
-- -----------------------------------------------------------------------------
do $$
begin
  execute 'alter table public.agent_memories replica identity full';

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'agent_memories'
  ) then
    alter publication supabase_realtime add table public.agent_memories;
  end if;
end$$;

-- -----------------------------------------------------------------------------
-- Apprendre aux agents qu'ils ont une mémoire
--
-- Une mémoire dont l'agent ignore l'existence ne se remplit jamais : il faut le
-- lui dire dans son prompt système, et lui donner des critères pour trier.
--
-- Appliqué au catalogue ET aux agents déjà installés, y compris ceux dont le
-- prompt a été personnalisé : c'est une note de capacité, pas un changement de
-- personnalité. Le garde `position(...) = 0` rend l'opération rejouable sans
-- empiler le bloc.
-- -----------------------------------------------------------------------------
do $$
declare
  v_block text := E'\n\nMÉMOIRE\n'
    || E'Tu disposes d''une mémoire durable de cette entreprise. Les souvenirs '
    || E'pertinents te sont fournis à chaque échange.\n'
    || E'Retiens ce qui restera vrai dans un mois : identité et préférences du '
    || E'dirigeant, clients et fournisseurs clés, décisions arrêtées, règles de '
    || E'fonctionnement, échéances structurantes.\n'
    || E'Ne retiens pas : le contenu d''une conversation ordinaire, une '
    || E'information déjà connue, un détail sans conséquence.\n'
    || E'Si une information mémorisée devient fausse, signale-le explicitement '
    || E'plutôt que de l''ignorer.';
begin
  update public.agent_templates
  set system_prompt = system_prompt || v_block
  where btrim(system_prompt) <> ''
    and position('MÉMOIRE' in system_prompt) = 0;

  update public.agents
  set system_prompt = system_prompt || v_block
  where coalesce(btrim(system_prompt), '') <> ''
    and position('MÉMOIRE' in system_prompt) = 0;
end$$;
