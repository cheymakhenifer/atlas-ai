import { createClient } from '@/lib/supabase/server';
import { unwrapList } from '@/lib/queries/helpers';
import type { AgentMemoryRow } from '@/types';

/**
 * Tout ce que les agents savent de cette entreprise.
 *
 * Volontairement non filtré par agent : le dirigeant doit pouvoir consulter
 * l'intégralité de la mémoire, y compris les souvenirs privés d'un manager.
 */
export async function getMemories(
  organisationId: string,
  limit = 100,
): Promise<AgentMemoryRow[]> {
  const supabase = createClient();

  const result = await supabase
    .from('agent_memories')
    .select('*')
    .eq('organisation_id', organisationId)
    .order('importance', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);

  return unwrapList<AgentMemoryRow>(result, 'mémoire');
}
