-- =============================================================================
-- Atlas AI — schéma applicatif
-- À exécuter dans le SQL Editor Supabase (ou via `supabase db push`).
--
-- Principe : toute table métier porte `organisation_id`. Le cloisonnement
-- multi-tenant est appliqué par la base (RLS), pas par le code applicatif.
-- Même une requête mal filtrée côté Next.js ne peut pas fuiter de données.
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- Types
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'agent_status') then
    create type public.agent_status as enum ('active', 'idle', 'attention');
  end if;
  if not exists (select 1 from pg_type where typname = 'member_role') then
    create type public.member_role as enum ('owner', 'admin', 'member', 'viewer');
  end if;
  if not exists (select 1 from pg_type where typname = 'tag_tone') then
    create type public.tag_tone as enum ('red', 'amber', 'green', 'blue', 'neutral');
  end if;
  if not exists (select 1 from pg_type where typname = 'delta_direction') then
    create type public.delta_direction as enum ('up', 'down', 'neutral');
  end if;
  if not exists (select 1 from pg_type where typname = 'integration_status') then
    create type public.integration_status as enum ('connected', 'planned', 'error');
  end if;
  if not exists (select 1 from pg_type where typname = 'chat_role') then
    create type public.chat_role as enum ('user', 'assistant');
  end if;
end$$;

-- -----------------------------------------------------------------------------
-- Socle : organisations, profils, appartenances
-- -----------------------------------------------------------------------------
create table if not exists public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  job_title text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'member',
  created_at timestamptz not null default now(),
  unique (organisation_id, user_id)
);

-- -----------------------------------------------------------------------------
-- Agents et données métier
-- -----------------------------------------------------------------------------
create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  slug text not null,
  name text not null,
  description text,
  status public.agent_status not null default 'idle',
  status_label text,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  unique (organisation_id, slug)
);

create table if not exists public.metrics (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  key text not null,
  label text not null,
  value text not null,
  delta_label text,
  delta_direction public.delta_direction not null default 'neutral',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  unique (organisation_id, key)
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  agent_slug text,
  message text not null,
  tone public.tag_tone not null default 'neutral',
  created_at timestamptz not null default now()
);

create table if not exists public.decisions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  title text not null,
  rationale text,
  status_label text not null,
  tone public.tag_tone not null default 'blue',
  created_at timestamptz not null default now()
);

create table if not exists public.manager_reports (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  agent_slug text not null,
  label text not null,
  received_at timestamptz not null default now(),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.contracts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  title text not null,
  summary text,
  status_label text not null,
  tone public.tag_tone not null default 'blue',
  due_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null,
  stage_label text,
  amount_cents bigint not null default 0,
  currency text not null default 'EUR',
  created_at timestamptz not null default now()
);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null,
  summary text,
  status_label text not null,
  tone public.tag_tone not null default 'blue',
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  reference text not null,
  customer text not null,
  summary text,
  status_label text not null,
  tone public.tag_tone not null default 'blue',
  created_at timestamptz not null default now()
);

create table if not exists public.executive_items (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  title text not null,
  summary text,
  status_label text not null,
  tone public.tag_tone not null default 'blue',
  scheduled_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.integrations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null,
  description text,
  status public.integration_status not null default 'planned',
  status_label text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  agent_slug text not null,
  role public.chat_role not null,
  content text not null,
  created_at timestamptz not null default now()
);

-- Index sur la clé de cloisonnement : chaque écran filtre dessus.
create index if not exists agents_organisation_idx on public.agents (organisation_id);
create index if not exists metrics_organisation_idx on public.metrics (organisation_id);
create index if not exists activities_organisation_idx on public.activities (organisation_id, created_at desc);
create index if not exists decisions_organisation_idx on public.decisions (organisation_id);
create index if not exists manager_reports_organisation_idx on public.manager_reports (organisation_id);
create index if not exists contracts_organisation_idx on public.contracts (organisation_id);
create index if not exists deals_organisation_idx on public.deals (organisation_id);
create index if not exists campaigns_organisation_idx on public.campaigns (organisation_id);
create index if not exists orders_organisation_idx on public.orders (organisation_id);
create index if not exists executive_items_organisation_idx on public.executive_items (organisation_id);
create index if not exists integrations_organisation_idx on public.integrations (organisation_id);
create index if not exists chat_messages_thread_idx on public.chat_messages (organisation_id, user_id, agent_slug, created_at);
create index if not exists memberships_user_idx on public.memberships (user_id);

-- -----------------------------------------------------------------------------
-- Fonctions d'appui aux policies
--
-- `security definer` : indispensable pour interroger `memberships` depuis une
-- policy posée sur `memberships` sans provoquer de récursion infinie.
-- -----------------------------------------------------------------------------
create or replace function public.current_organisation_ids()
returns setof uuid
language sql
security definer
set search_path = public
stable
as $$
  select organisation_id from public.memberships where user_id = auth.uid();
$$;

create or replace function public.is_organisation_admin(target_organisation uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.memberships
    where user_id = auth.uid()
      and organisation_id = target_organisation
      and role in ('owner', 'admin')
  );
$$;

-- -----------------------------------------------------------------------------
-- Création automatique du profil à l'inscription
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.organisations enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;

drop policy if exists organisations_select on public.organisations;
create policy organisations_select on public.organisations
  for select using (id in (select public.current_organisation_ids()));

drop policy if exists organisations_update on public.organisations;
create policy organisations_update on public.organisations
  for update using (public.is_organisation_admin(id));

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select using (
    id = auth.uid()
    or exists (
      select 1 from public.memberships m
      where m.user_id = profiles.id
        and m.organisation_id in (select public.current_organisation_ids())
    )
  );

drop policy if exists profiles_write on public.profiles;
create policy profiles_write on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists memberships_select on public.memberships;
create policy memberships_select on public.memberships
  for select using (
    user_id = auth.uid()
    or organisation_id in (select public.current_organisation_ids())
  );

drop policy if exists memberships_write on public.memberships;
create policy memberships_write on public.memberships
  for all using (public.is_organisation_admin(organisation_id))
  with check (public.is_organisation_admin(organisation_id));

-- Tables métier : même règle partout, générée pour éviter la duplication.
-- Lecture : tout membre de l'organisation. Écriture : administrateurs.
do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'agents', 'metrics', 'activities', 'decisions', 'manager_reports',
    'contracts', 'deals', 'campaigns', 'orders', 'executive_items', 'integrations'
  ]
  loop
    execute format('alter table public.%I enable row level security;', target_table);

    execute format('drop policy if exists %I on public.%I;', target_table || '_select', target_table);
    execute format(
      'create policy %I on public.%I for select using (organisation_id in (select public.current_organisation_ids()));',
      target_table || '_select', target_table
    );

    execute format('drop policy if exists %I on public.%I;', target_table || '_write', target_table);
    execute format(
      'create policy %I on public.%I for all using (public.is_organisation_admin(organisation_id)) with check (public.is_organisation_admin(organisation_id));',
      target_table || '_write', target_table
    );
  end loop;
end$$;

-- Conversations : chacun ne voit que ses propres échanges avec les agents.
alter table public.chat_messages enable row level security;

drop policy if exists chat_messages_select on public.chat_messages;
create policy chat_messages_select on public.chat_messages
  for select using (
    user_id = auth.uid()
    and organisation_id in (select public.current_organisation_ids())
  );

drop policy if exists chat_messages_insert on public.chat_messages;
create policy chat_messages_insert on public.chat_messages
  for insert with check (
    user_id = auth.uid()
    and organisation_id in (select public.current_organisation_ids())
  );
