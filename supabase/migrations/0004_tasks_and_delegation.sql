-- =============================================================================
-- Atlas AI — Migration 0004
-- Tâches et délégation entre agents
--
-- ADDITIVE et REJOUABLE. Aucun `drop table`, aucune colonne existante modifiée.
--
-- C'est la table qui fait passer Atlas du chatbot à l'équipe d'e-salariés :
-- le CEO ne se contente plus de répondre, il crée du travail et l'assigne à un
-- manager, qu'Atlas déclenche automatiquement.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tâches
--
-- `status` et `priority` en `text` + CHECK (même raison qu'en 0002 : ces
-- domaines vont s'enrichir, et `alter type ... add value` ne s'exécute pas dans
-- une transaction).
--
-- Une tâche peut naître d'un humain (`created_by_user`) ou d'un agent
-- (`created_by_agent`). Elle est exécutée par `assigned_agent`.
-- -----------------------------------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,

  title text not null,
  description text,

  status text not null default 'todo'
    check (status in ('todo', 'in_progress', 'waiting_validation', 'done', 'failed', 'cancelled')),
  priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),

  -- Origine : l'un des deux est renseigné, jamais les deux.
  created_by_agent text,
  created_by_user uuid references auth.users (id) on delete set null,

  -- Manager en charge. Null = tâche non encore attribuée.
  assigned_agent text,

  -- Validation du dirigeant avant que la tâche soit considérée terminée.
  requires_validation boolean not null default false,
  validated_at timestamptz,
  validated_by uuid references auth.users (id) on delete set null,

  -- Ce que l'agent a produit.
  result text,

  -- Chaînage : une tâche déléguée pointe vers celle qui l'a engendrée.
  parent_task_id uuid references public.tasks (id) on delete cascade,
  -- Profondeur dans la chaîne de délégation. Plafonnée : voir create_agent_task.
  depth integer not null default 0,

  -- Exécution qui a créé cette tâche, pour remonter la trace.
  run_id uuid references public.agent_runs (id) on delete set null,

  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tasks_organisation_idx
  on public.tasks (organisation_id, created_at desc);
create index if not exists tasks_open_idx
  on public.tasks (organisation_id, status)
  where status in ('todo', 'in_progress', 'waiting_validation');
create index if not exists tasks_assigned_idx
  on public.tasks (organisation_id, assigned_agent, status);

drop trigger if exists tasks_touch on public.tasks;
create trigger tasks_touch
  before update on public.tasks
  for each row execute function public.touch_updated_at();

alter table public.tasks enable row level security;

-- Lecture : tout membre de l'organisation.
drop policy if exists tasks_select on public.tasks;
create policy tasks_select on public.tasks
  for select using (organisation_id in (select public.current_organisation_ids()));

-- Écriture : administrateurs. C'est le dirigeant qui valide ou refuse.
-- Les agents écrivent via `service_role`, hors RLS.
drop policy if exists tasks_write on public.tasks;
create policy tasks_write on public.tasks
  for all using (public.is_organisation_admin(organisation_id))
  with check (public.is_organisation_admin(organisation_id));

-- -----------------------------------------------------------------------------
-- 2. Création d'une tâche par un agent — avec les garde-fous
--
-- Les règles sont ici, en base, et non dans la route applicative : elles
-- s'appliquent alors quel que soit l'appelant, y compris un futur worker ou une
-- console d'administration.
--
-- Le risque majeur d'un système multi-agents est la boucle : deux agents qui se
-- délèguent mutuellement du travail consomment un budget LLM illimité en
-- quelques minutes. Trois garde-fous :
--   - profondeur de délégation plafonnée ;
--   - auto-assignation interdite ;
--   - nombre de tâches ouvertes plafonné par organisation.
-- -----------------------------------------------------------------------------
create or replace function public.create_agent_task(
  p_organisation_id uuid,
  p_title text,
  p_description text default null,
  p_assigned_agent text default null,
  p_created_by_agent text default null,
  p_created_by_user uuid default null,
  p_priority text default 'normal',
  p_requires_validation boolean default false,
  p_parent_task_id uuid default null,
  p_run_id uuid default null,
  p_due_at timestamptz default null
)
returns public.tasks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_depth      integer := 0;
  v_open_count integer;
  v_task       public.tasks%rowtype;
begin
  if coalesce(btrim(p_title), '') = '' then
    raise exception 'TITLE_REQUIRED';
  end if;

  -- Un agent qui s'assigne sa propre tâche se rappellerait indéfiniment.
  if p_assigned_agent is not null
     and p_created_by_agent is not null
     and p_assigned_agent = p_created_by_agent then
    raise exception 'SELF_ASSIGNMENT_FORBIDDEN';
  end if;

  -- Profondeur : une délégation hérite de son parent, +1.
  if p_parent_task_id is not null then
    select depth + 1 into v_depth
    from public.tasks
    where id = p_parent_task_id and organisation_id = p_organisation_id;

    if not found then
      raise exception 'PARENT_TASK_NOT_FOUND';
    end if;

    if v_depth > 3 then
      raise exception 'DELEGATION_TOO_DEEP';
    end if;
  end if;

  -- Emballement : au-delà de 200 tâches ouvertes, on refuse d'en créer d'autres.
  select count(*) into v_open_count
  from public.tasks
  where organisation_id = p_organisation_id
    and status in ('todo', 'in_progress', 'waiting_validation');

  if v_open_count >= 200 then
    raise exception 'TOO_MANY_OPEN_TASKS';
  end if;

  insert into public.tasks (
    organisation_id, title, description, assigned_agent,
    created_by_agent, created_by_user, priority, requires_validation,
    parent_task_id, depth, run_id, due_at,
    status
  )
  values (
    p_organisation_id, btrim(p_title), nullif(btrim(coalesce(p_description, '')), ''),
    nullif(btrim(coalesce(p_assigned_agent, '')), ''),
    nullif(btrim(coalesce(p_created_by_agent, '')), ''),
    p_created_by_user,
    case when p_priority in ('low', 'normal', 'high', 'urgent') then p_priority else 'normal' end,
    coalesce(p_requires_validation, false),
    p_parent_task_id, v_depth, p_run_id, p_due_at,
    'todo'
  )
  returning * into v_task;

  return v_task;
end;
$$;

revoke all on function public.create_agent_task(
  uuid, text, text, text, text, uuid, text, boolean, uuid, uuid, timestamptz
) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Mise à jour d'une tâche par un agent
--
-- `waiting_validation` n'est jamais franchi par un agent : seul le dirigeant
-- peut faire passer une tâche à `done` quand une validation est requise.
-- -----------------------------------------------------------------------------
create or replace function public.update_agent_task(
  p_task_id uuid,
  p_status text default null,
  p_result text default null,
  p_assigned_agent text default null
)
returns public.tasks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task   public.tasks%rowtype;
  v_status text;
begin
  select * into v_task from public.tasks where id = p_task_id for update;

  if not found then
    raise exception 'TASK_NOT_FOUND';
  end if;

  v_status := coalesce(nullif(btrim(coalesce(p_status, '')), ''), v_task.status);

  if v_status not in ('todo', 'in_progress', 'waiting_validation', 'done', 'failed', 'cancelled') then
    raise exception 'INVALID_STATUS';
  end if;

  -- Un agent ne s'auto-valide pas : si la tâche exige un accord humain, le
  -- mieux qu'il puisse faire est de la présenter à la validation.
  if v_status = 'done' and v_task.requires_validation and v_task.validated_at is null then
    v_status := 'waiting_validation';
  end if;

  update public.tasks
  set status         = v_status,
      result         = coalesce(nullif(btrim(coalesce(p_result, '')), ''), result),
      assigned_agent = coalesce(nullif(btrim(coalesce(p_assigned_agent, '')), ''), assigned_agent)
  where id = p_task_id
  returning * into v_task;

  return v_task;
end;
$$;

revoke all on function public.update_agent_task(uuid, text, text, text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Décision du dirigeant
--
-- Appelée depuis l'application avec la session de l'utilisateur : le contrôle
-- d'administrateur porte donc sur la personne réellement connectée.
-- -----------------------------------------------------------------------------
create or replace function public.decide_task(
  p_task_id uuid,
  p_approve boolean
)
returns public.tasks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task public.tasks%rowtype;
begin
  select * into v_task from public.tasks where id = p_task_id for update;

  if not found then
    raise exception 'TASK_NOT_FOUND';
  end if;

  if not public.is_organisation_admin(v_task.organisation_id) then
    raise exception 'FORBIDDEN';
  end if;

  update public.tasks
  set status       = case when p_approve then 'done' else 'cancelled' end,
      validated_at = now(),
      validated_by = auth.uid()
  where id = p_task_id
  returning * into v_task;

  insert into public.activities (organisation_id, agent_slug, message, tone)
  values (
    v_task.organisation_id,
    v_task.assigned_agent,
    case when p_approve
      then 'Vous avez validé : ' || v_task.title
      else 'Vous avez refusé : ' || v_task.title
    end,
    case when p_approve then 'green' else 'amber' end
  );

  return v_task;
end;
$$;

revoke all on function public.decide_task(uuid, boolean) from public;
grant execute on function public.decide_task(uuid, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Temps réel
-- -----------------------------------------------------------------------------
do $$
begin
  execute 'alter table public.tasks replica identity full';

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tasks'
  ) then
    alter publication supabase_realtime add table public.tasks;
  end if;
end$$;
