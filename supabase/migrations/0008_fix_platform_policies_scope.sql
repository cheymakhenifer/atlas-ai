-- =============================================================================
-- Atlas AI — Migration 0008
-- Correctif : les policies plateforme cassaient les lectures anonymes
--
-- ADDITIVE et REJOUABLE. Remplace uniquement les policies créées en 0007.
--
-- Symptôme : toute lecture anonyme sur les tables concernées échouait avec
--   42501 — permission denied for function is_platform_admin
-- au lieu de renvoyer une liste vide.
--
-- Cause : PostgreSQL évalue TOUTES les policies permissives d'une table, y
-- compris pour un rôle qui ne peut pas les satisfaire. Les policies de 0007
-- appellent `is_platform_admin()`, dont l'exécution n'était accordée qu'à
-- `authenticated`. Le rôle `anon` déclenchait donc une erreur de permission
-- avant même que la question de l'accès aux lignes ne se pose.
--
-- Correctif : restreindre ces policies au rôle `authenticated`. Un
-- super-administrateur est toujours connecté ; il n'y a aucune raison
-- d'évaluer sa policy pour un visiteur anonyme. `anon` ne voit alors plus que
-- les policies d'origine, et retrouve son comportement d'avant 0007.
-- =============================================================================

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
      'create policy %I on public.%I for select to authenticated using (public.is_platform_admin());',
      target_table || '_platform_read', target_table
    );
  end loop;
end$$;

-- Même raisonnement pour l'écriture du catalogue.
drop policy if exists agent_templates_platform_write on public.agent_templates;
create policy agent_templates_platform_write on public.agent_templates
  for all to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

-- Ceinture et bretelles : accorder aussi l'exécution à `anon`. La fonction
-- renvoie `false` quand `auth.uid()` est nul, donc elle n'expose rien. Cela
-- évite qu'une policy future écrite sans `to authenticated` reproduise la panne.
grant execute on function public.is_platform_admin() to anon;
