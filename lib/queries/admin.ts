import { createClient } from '@/lib/supabase/server';
import { unwrapList } from '@/lib/queries/helpers';
import type { AgentRunRow, AgentTemplateRow, OrganisationRow } from '@/types';

/** Plafond de lecture : voir le commentaire de `lib/queries/usage.ts`. */
const MAX_RUNS_SCANNED = 5000;

export interface OrganisationOverview {
  organisation: OrganisationRow;
  members: number;
  runs: number;
  failedRuns: number;
  costUsd: number;
  lastActivityAt: string | null;
}

/**
 * Vue d'ensemble de tous les clients.
 *
 * Accessible uniquement à un super-administrateur : ce sont les policies
 * `*_platform_read` (migration 0007) qui l'autorisent, pas un contournement
 * de la RLS. La requête utilise la session de l'administrateur.
 */
export async function getAllOrganisations(): Promise<OrganisationOverview[]> {
  const supabase = createClient();

  const organisations = unwrapList<OrganisationRow>(
    await supabase.from('organisations').select('*').order('created_at', { ascending: false }),
    'organisations',
  );

  if (organisations.length === 0) return [];

  const [memberships, runs] = await Promise.all([
    supabase.from('memberships').select('organisation_id'),
    supabase
      .from('agent_runs')
      .select('organisation_id, status, cost_usd, created_at')
      .order('created_at', { ascending: false })
      .limit(MAX_RUNS_SCANNED),
  ]);

  const memberCount = new Map<string, number>();
  for (const row of memberships.data ?? []) {
    memberCount.set(row.organisation_id, (memberCount.get(row.organisation_id) ?? 0) + 1);
  }

  const stats = new Map<string, { runs: number; failed: number; cost: number; last: string | null }>();
  for (const run of (runs.data ?? []) as Array<
    Pick<AgentRunRow, 'organisation_id' | 'status' | 'cost_usd' | 'created_at'>
  >) {
    const entry = stats.get(run.organisation_id) ?? { runs: 0, failed: 0, cost: 0, last: null };
    entry.runs += 1;
    if (run.status === 'failed') entry.failed += 1;
    entry.cost += Number(run.cost_usd ?? 0);
    // Les exécutions arrivent triées du plus récent au plus ancien.
    entry.last = entry.last ?? run.created_at;
    stats.set(run.organisation_id, entry);
  }

  return organisations.map((organisation) => {
    const entry = stats.get(organisation.id);
    return {
      organisation,
      members: memberCount.get(organisation.id) ?? 0,
      runs: entry?.runs ?? 0,
      failedRuns: entry?.failed ?? 0,
      costUsd: entry?.cost ?? 0,
      lastActivityAt: entry?.last ?? null,
    };
  });
}

/** Catalogue global des agents, pour édition par la plateforme. */
export async function getAgentTemplates(): Promise<AgentTemplateRow[]> {
  const supabase = createClient();
  return unwrapList<AgentTemplateRow>(
    await supabase.from('agent_templates').select('*').order('position'),
    'catalogue',
  );
}
