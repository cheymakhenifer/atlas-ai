import { createClient } from '@/lib/supabase/server';
import { unwrapList, unwrapMaybe } from '@/lib/queries/helpers';
import type { AgentRow } from '@/types';

/** Agents configurés pour l'organisation, dans leur ordre d'affichage. */
export async function getAgents(organisationId: string): Promise<AgentRow[]> {
  const supabase = createClient();
  const result = await supabase
    .from('agents')
    .select('*')
    .eq('organisation_id', organisationId)
    .order('position', { ascending: true });

  return unwrapList(result, 'agents');
}

export async function getAgentBySlug(
  organisationId: string,
  slug: string,
): Promise<AgentRow | null> {
  const supabase = createClient();
  const result = await supabase
    .from('agents')
    .select('*')
    .eq('organisation_id', organisationId)
    .eq('slug', slug)
    .maybeSingle();

  return unwrapMaybe(result, `agent ${slug}`);
}
