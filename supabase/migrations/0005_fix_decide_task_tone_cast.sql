-- =============================================================================
-- Atlas AI — Migration 0005
-- Correctif : decide_task échouait sur un transtypage manquant
--
-- ADDITIVE et REJOUABLE. Remplace une seule fonction, aucune donnée touchée.
--
-- Symptôme : valider ou refuser une tâche renvoyait
--   42804 — column "tone" is of type tag_tone but expression is of type text
--
-- Cause : dans une expression `CASE WHEN … THEN 'green' ELSE 'amber' END`,
-- PostgreSQL résout les littéraux en `text`, et ne convertit pas
-- implicitement `text` vers un type énuméré lors d'une insertion. Un littéral
-- SEUL (`'blue'`) fonctionne, parce qu'il reste de type `unknown` et se laisse
-- résoudre en `tag_tone` — d'où le fait que les autres insertions passaient.
--
-- Correctif : transtypage explicite. C'est aussi la forme la plus lisible :
-- elle dit au lecteur que cette colonne est un énuméré.
-- =============================================================================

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

  -- Une tâche déjà tranchée ne se re-valide pas : sinon un double clic
  -- réécrirait la décision et empilerait les lignes de journal.
  if v_task.status in ('done', 'cancelled') then
    return v_task;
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
    -- Transtypage explicite : c'est ce qui manquait en 0004.
    (case when p_approve then 'green' else 'amber' end)::public.tag_tone
  );

  return v_task;
end;
$$;

revoke all on function public.decide_task(uuid, boolean) from public;
grant execute on function public.decide_task(uuid, boolean) to authenticated;
