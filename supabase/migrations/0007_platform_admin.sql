-- =============================================================================
-- Atlas AI — Migration 0007
-- Super-administration de la plateforme
--
-- ADDITIVE et REJOUABLE. Aucune policy existante n'est modifiée.
--
-- MÉTHODE : on AJOUTE des policies permissives plutôt que de réécrire celles
-- qui protègent déjà les clients. Les policies permissives se combinent par OU :
-- une nouvelle policy ne peut donc qu'élargir l'accès du super-administrateur,
-- jamais affaiblir le cloisonnement entre organisations. Toucher aux policies
-- existantes ferait courir le risque inverse.
--
-- Un super-administrateur voit les données de tous les clients. Chaque
-- consultation de données sensibles est journalisée dans `admin_audit_log` :
-- sans trace, l'accès aux conversations d'un client n'est pas défendable.
-- =============================================================================

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;

-- Aucune policy : cette table n'est lisible et modifiable que par le
-- `service_role`. Un administrateur ne peut pas s'auto-promouvoir depuis
-- l'application, ni découvrir qui d'autre l'est.

-- -----------------------------------------------------------------------------
-- Test d'appartenance
--
-- `security definer` : la fonction lit `platform_admins`, que l'appelant ne
-- peut pas lire lui-même. `stable` pour être évaluée une fois par requête.
-- -----------------------------------------------------------------------------
create or replace function public.is_platform_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.platform_admins where user_id = auth.uid()
  );
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- -----------------------------------------------------------------------------
-- Journal d'audit
--
-- Enregistre ce qu'un super-administrateur a consulté, et quand. C'est la
-- contrepartie du droit de regard : le client peut savoir qui a vu ses données.
-- -----------------------------------------------------------------------------
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references auth.users (id) on delete cascade,
  organisation_id uuid references public.organisations (id) on delete set null,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_recent_idx
  on public.admin_audit_log (created_at desc);

alter table public.admin_audit_log enable row level security;

-- Le super-administrateur relit ses propres traces. L'écriture passe par le
-- `service_role` : personne ne peut effacer ni forger une entrée depuis l'app.
drop policy if exists admin_audit_log_select on public.admin_audit_log;
create policy admin_audit_log_select on public.admin_audit_log
  for select using (public.is_platform_admin());

-- -----------------------------------------------------------------------------
-- Accès transverse en LECTURE
--
-- Générée en boucle pour rester exhaustive et cohérente. Chaque policy est
-- distincte de celles des clients : les supprimer rendrait simplement le
-- super-administrateur aveugle, sans jamais exposer un client à un autre.
-- -----------------------------------------------------------------------------
do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'organisations', 'memberships', 'profiles', 'agents', 'agent_runs',
    'tasks', 'activities', 'chat_messages', 'agent_memories',
    'metrics', 'decisions', 'manager_reports', 'contracts', 'deals',
    'campaigns', 'orders', 'executive_items', 'integrations'
  ]
  loop
    execute format('drop policy if exists %I on public.%I;', target_table || '_platform_read', target_table);
    execute format(
      'create policy %I on public.%I for select using (public.is_platform_admin());',
      target_table || '_platform_read', target_table
    );
  end loop;
end$$;

-- -----------------------------------------------------------------------------
-- Catalogue d'agents : lecture ET écriture
--
-- C'est ici que le super-administrateur modifie les prompts et crée de
-- nouveaux agents, sans redéploiement. Seule table que la plateforme peut
-- écrire depuis l'application.
-- -----------------------------------------------------------------------------
drop policy if exists agent_templates_platform_write on public.agent_templates;
create policy agent_templates_platform_write on public.agent_templates
  for all using (public.is_platform_admin())
  with check (public.is_platform_admin());

-- -----------------------------------------------------------------------------
-- Promotion d'un compte
--
-- Volontairement non exposée à l'application : devenir super-administrateur
-- doit passer par un accès direct à la base. Exécuter dans le SQL Editor :
--
--   insert into public.platform_admins (user_id, note)
--   select id, 'fondateur' from auth.users where email = 'vous@exemple.com'
--   on conflict (user_id) do nothing;
-- -----------------------------------------------------------------------------
