-- =============================================================================
-- Atlas AI — Migration 0011
-- Un document ne reste plus « en analyse » indéfiniment
--
-- ADDITIVE et REJOUABLE.
--
-- Observé en production : n8n accuse réception d'un `document.uploaded`, puis
-- échoue silencieusement dans sa branche d'extraction. Aucun rappel n'arrive.
-- Le document restait au statut `processing` À VIE, sans que l'utilisateur
-- puisse comprendre ni relancer.
--
-- Même remède que pour les exécutions d'agent (`expire_stale_agent_runs`) :
-- au-delà d'un délai, le document bascule en échec avec un message qui dit quoi
-- faire. Un système qui reste bloqué sans rien dire est pire qu'un système qui
-- échoue franchement.
-- =============================================================================

create or replace function public.expire_stale_documents(
  p_organisation_id uuid,
  p_older_than interval default '15 minutes'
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

  update public.documents
  set status = 'failed',
      extraction_error =
        'Aucune réponse du service d''analyse. Vérifiez le workflow n8n, '
        || 'puis supprimez et redéposez le document.'
  where organisation_id = p_organisation_id
    and status in ('uploaded', 'processing')
    and created_at < now() - p_older_than;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.expire_stale_documents(uuid, interval) from public;
grant execute on function public.expire_stale_documents(uuid, interval) to authenticated;
