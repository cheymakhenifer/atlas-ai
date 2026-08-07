import { createClient } from '@/lib/supabase/server';
import { unwrapList } from '@/lib/queries/helpers';
import type { AgentRunRow } from '@/types';

/**
 * Plafond de lignes agrégées côté application.
 *
 * L'agrégation est faite en TypeScript et non en SQL, pour éviter une migration
 * supplémentaire à ce stade. Au-delà de ce volume, il faudra une vue matérialisée
 * ou une fonction d'agrégation : la lecture de plusieurs milliers de lignes à
 * chaque affichage ne tiendra pas. Le seuil est signalé dans le retour.
 */
const MAX_RUNS_SCANNED = 2000;

export interface AgentUsage {
  agentSlug: string;
  runs: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
}

export interface UsageSummary {
  /** Début de la période couverte (1er du mois courant). */
  since: string;
  runs: number;
  succeeded: number;
  failed: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  /** Ventilation par agent, du plus coûteux au moins coûteux. */
  byAgent: AgentUsage[];
  /** Vrai si le plafond de lecture a été atteint : les chiffres sont minorés. */
  truncated: boolean;
}

/**
 * Consommation du mois en cours pour une organisation.
 *
 * Les données viennent de `agent_runs`, alimenté par le moteur à chaque tour
 * d'agent. Un workflow n8n qui ne renvoie ni `model` ni `tokens` laissera ces
 * colonnes vides : le nombre d'exécutions restera juste, pas le coût.
 */
export async function getMonthlyUsage(organisationId: string): Promise<UsageSummary> {
  const supabase = createClient();

  const now = new Date();
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();

  const result = await supabase
    .from('agent_runs')
    .select('agent_slug, status, tokens_in, tokens_out, cost_usd')
    .eq('organisation_id', organisationId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(MAX_RUNS_SCANNED);

  const runs = unwrapList<
    Pick<AgentRunRow, 'agent_slug' | 'status' | 'tokens_in' | 'tokens_out' | 'cost_usd'>
  >(result, 'consommation');

  const perAgent = new Map<string, AgentUsage>();
  const summary: UsageSummary = {
    since,
    runs: runs.length,
    succeeded: 0,
    failed: 0,
    tokensIn: 0,
    tokensOut: 0,
    costUsd: 0,
    byAgent: [],
    truncated: runs.length >= MAX_RUNS_SCANNED,
  };

  for (const run of runs) {
    if (run.status === 'succeeded') summary.succeeded += 1;
    if (run.status === 'failed') summary.failed += 1;

    const tokensIn = run.tokens_in ?? 0;
    const tokensOut = run.tokens_out ?? 0;
    // `cost_usd` est un `numeric` : PostgREST le renvoie en chaîne pour ne pas
    // perdre de précision. `Number()` est sûr ici, les montants sont petits.
    const cost = Number(run.cost_usd ?? 0);

    summary.tokensIn += tokensIn;
    summary.tokensOut += tokensOut;
    summary.costUsd += cost;

    const entry = perAgent.get(run.agent_slug) ?? {
      agentSlug: run.agent_slug,
      runs: 0,
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
    };
    entry.runs += 1;
    entry.tokensIn += tokensIn;
    entry.tokensOut += tokensOut;
    entry.costUsd += cost;
    perAgent.set(run.agent_slug, entry);
  }

  summary.byAgent = [...perAgent.values()].sort((a, b) => b.costUsd - a.costUsd || b.runs - a.runs);

  return summary;
}
