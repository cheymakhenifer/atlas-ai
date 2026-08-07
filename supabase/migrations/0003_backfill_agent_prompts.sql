-- =============================================================================
-- Atlas AI — Migration 0003
-- Rattrapage des organisations créées avant le catalogue d'agents
--
-- ADDITIVE et REJOUABLE. Aucune donnée personnalisée n'est écrasée.
--
-- Problème : une organisation créée avant la migration 0001 n'a que 6 agents
-- (ni Finance ni RH) et surtout aucun `system_prompt` — la colonne n'existait
-- pas. Le moteur transmet alors un prompt vide à n8n, et l'agent n'a plus
-- d'identité ni de règles.
--
-- `sync_organisation_agents()` installait bien les agents manquants, mais son
-- `on conflict do nothing` laissait les agents existants sans prompt. Cette
-- migration la remplace par une version qui fait les deux.
-- =============================================================================

-- `create or replace` ne peut PAS changer le type de retour d'une fonction
-- existante (`integer` en 0001 → `jsonb` ici) : PostgreSQL lève
-- « cannot change return type of existing function ». Le drop est donc
-- obligatoire. Il est sans risque : la fonction est recréée juste après, et
-- rien d'autre en base n'en dépend.
drop function if exists public.sync_organisation_agents(uuid);

create or replace function public.sync_organisation_agents(p_organisation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_installed integer;
  v_filled    integer;
begin
  if not public.is_organisation_admin(p_organisation_id) then
    raise exception 'FORBIDDEN';
  end if;

  -- 1. Installer les agents du catalogue absents de cette organisation.
  insert into public.agents (
    organisation_id, slug, name, description, system_prompt, status, status_label, position
  )
  select p_organisation_id, t.slug, t.name, t.description, t.system_prompt, 'idle', 'Prêt', t.position
  from public.agent_templates t
  where t.is_default
  on conflict (organisation_id, slug) do nothing;

  get diagnostics v_installed = row_count;

  -- 2. Combler les prompts manquants depuis le catalogue.
  --    Uniquement quand le prompt est absent ou vide : un prompt déjà
  --    personnalisé pour ce client n'est JAMAIS écrasé.
  update public.agents a
  set system_prompt = t.system_prompt,
      description   = coalesce(a.description, t.description)
  from public.agent_templates t
  where a.organisation_id = p_organisation_id
    and a.slug = t.slug
    and coalesce(btrim(a.system_prompt), '') = ''
    and btrim(t.system_prompt) <> '';

  get diagnostics v_filled = row_count;

  return jsonb_build_object('installed', v_installed, 'prompts_filled', v_filled);
end;
$$;

revoke all on function public.sync_organisation_agents(uuid) from public;
grant execute on function public.sync_organisation_agents(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Rattrapage automatique de toutes les organisations existantes.
--
-- Exécuté ici avec les droits du propriétaire de la migration, donc sans passer
-- par le contrôle d'administrateur : c'est une opération de maintenance, pas
-- une action utilisateur.
-- -----------------------------------------------------------------------------
do $$
declare
  v_org record;
begin
  for v_org in select id from public.organisations loop
    insert into public.agents (
      organisation_id, slug, name, description, system_prompt, status, status_label, position
    )
    select v_org.id, t.slug, t.name, t.description, t.system_prompt, 'idle', 'Prêt', t.position
    from public.agent_templates t
    where t.is_default
    on conflict (organisation_id, slug) do nothing;

    update public.agents a
    set system_prompt = t.system_prompt,
        description   = coalesce(a.description, t.description)
    from public.agent_templates t
    where a.organisation_id = v_org.id
      and a.slug = t.slug
      and coalesce(btrim(a.system_prompt), '') = ''
      and btrim(t.system_prompt) <> '';
  end loop;
end$$;
