import { createClient } from '@/lib/supabase/server';
import { unwrapList } from '@/lib/queries/helpers';
import type { AgentRunRow } from '@/types';

/**
 * Dernière exécution d'un agent pour un utilisateur donné.
 *
 * Sert à afficher « l'agent réfléchit… » tant que le tour est ouvert, et à
 * montrer l'erreur quand il a échoué — plutôt que de laisser la conversation
 * muette sans que personne ne comprenne pourquoi.
 */
export async function getLatestAgentRun(
  organisationId: string,
  userId: string,
  agentSlug: string,
): Promise<AgentRunRow | null> {
  const supabase = createClient();

  // Referme d'abord les exécutions abandonnées : si n8n ne rappelle jamais,
  // l'interface afficherait indéfiniment un agent en train de réfléchir.
  await supabase.rpc('expire_stale_agent_runs', { p_organisation_id: organisationId });

  const result = await supabase
    .from('agent_runs')
    .select('*')
    .eq('organisation_id', organisationId)
    .eq('agent_slug', agentSlug)
    .eq('requested_by', userId)
    .order('created_at', { ascending: false })
    .limit(1);

  const [run] = unwrapList<AgentRunRow>(result, 'exécution');
  return run ?? null;
}

/** Exécutions récentes de l'organisation, tous agents confondus. */
export async function getRecentAgentRuns(
  organisationId: string,
  limit = 20,
): Promise<AgentRunRow[]> {
  const supabase = createClient();

  const result = await supabase
    .from('agent_runs')
    .select('*')
    .eq('organisation_id', organisationId)
    .order('created_at', { ascending: false })
    .limit(limit);

  return unwrapList<AgentRunRow>(result, 'exécutions');
}
