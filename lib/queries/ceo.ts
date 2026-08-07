import { DEFAULT_LIST_LIMIT } from '@/lib/constants';
import { createClient } from '@/lib/supabase/server';
import { unwrapList } from '@/lib/queries/helpers';
import type { ChatMessageRow, DecisionRow, ManagerReportRow } from '@/types';

/** Décisions proposées par le CEO IA. */
export async function getDecisions(organisationId: string): Promise<DecisionRow[]> {
  const supabase = createClient();
  const result = await supabase
    .from('decisions')
    .select('*')
    .eq('organisation_id', organisationId)
    .order('created_at', { ascending: false });

  return unwrapList(result, 'décisions');
}

/** Rapports remontés par les managers au CEO IA. */
export async function getManagerReports(organisationId: string): Promise<ManagerReportRow[]> {
  const supabase = createClient();
  const result = await supabase
    .from('manager_reports')
    .select('*')
    .eq('organisation_id', organisationId)
    .order('received_at', { ascending: true });

  return unwrapList(result, 'rapports des managers');
}

/**
 * Historique de conversation avec un agent, pour l'utilisateur courant.
 * L'envoi de messages passera par un workflow n8n : non implémenté ici.
 */
export async function getChatMessages(
  organisationId: string,
  userId: string,
  agentSlug: string,
  limit: number = DEFAULT_LIST_LIMIT,
): Promise<ChatMessageRow[]> {
  const supabase = createClient();
  const result = await supabase
    .from('chat_messages')
    .select('*')
    .eq('organisation_id', organisationId)
    .eq('user_id', userId)
    .eq('agent_slug', agentSlug)
    .order('created_at', { ascending: true })
    .limit(limit);

  return unwrapList(result, 'messages');
}
