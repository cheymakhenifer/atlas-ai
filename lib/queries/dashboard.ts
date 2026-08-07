import { DEFAULT_LIST_LIMIT } from '@/lib/constants';
import { createClient } from '@/lib/supabase/server';
import { unwrapList } from '@/lib/queries/helpers';
import type { ActivityRow, MetricRow } from '@/types';

/** Indicateurs affichés en haut du tableau de bord. */
export async function getMetrics(organisationId: string): Promise<MetricRow[]> {
  const supabase = createClient();
  const result = await supabase
    .from('metrics')
    .select('*')
    .eq('organisation_id', organisationId)
    .order('position', { ascending: true });

  return unwrapList(result, 'indicateurs');
}

/** Flux d'activité récente, du plus récent au plus ancien. */
export async function getActivities(
  organisationId: string,
  limit: number = DEFAULT_LIST_LIMIT,
): Promise<ActivityRow[]> {
  const supabase = createClient();
  const result = await supabase
    .from('activities')
    .select('*')
    .eq('organisation_id', organisationId)
    .order('created_at', { ascending: false })
    .limit(limit);

  return unwrapList(result, 'activité');
}
