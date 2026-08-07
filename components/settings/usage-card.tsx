import { EmptyState } from '@/components/ui/empty-state';
import { ListRow } from '@/components/ui/list-row';
import { AGENTS } from '@/lib/agents';
import { formatCompact, formatUsd } from '@/lib/format';
import type { UsageSummary } from '@/lib/queries/usage';

function agentName(slug: string): string {
  return slug in AGENTS ? AGENTS[slug as keyof typeof AGENTS].fallbackName : slug;
}

interface UsageCardProps {
  usage: UsageSummary;
}

/**
 * Consommation du mois : exécutions, tokens, coût, ventilation par agent.
 *
 * Alimenté par `agent_runs`. Un workflow n8n qui ne renvoie ni modèle ni tokens
 * laisse ces colonnes vides — le nombre d'exécutions reste juste, le coût non.
 * On le dit plutôt que d'afficher un zéro trompeur.
 */
export function UsageCard({ usage }: UsageCardProps) {
  if (usage.runs === 0) {
    return <EmptyState message="Aucune activité ce mois-ci." />;
  }

  const costReported = usage.costUsd > 0;

  return (
    <div>
      <div className="usage-figures">
        <div>
          <div className="kpi-label">Coût du mois</div>
          <div className="kpi-value">{costReported ? formatUsd(usage.costUsd) : '—'}</div>
        </div>
        <div>
          <div className="kpi-label">Exécutions</div>
          <div className="kpi-value">{usage.runs}</div>
        </div>
        <div>
          <div className="kpi-label">Tokens</div>
          <div className="kpi-value">
            {formatCompact(usage.tokensIn + usage.tokensOut)}
          </div>
        </div>
      </div>

      {usage.failed > 0 ? (
        <div className="list-meta" style={{ marginBottom: 8 }}>
          {usage.failed} exécution{usage.failed > 1 ? 's' : ''} en échec ce mois-ci.
        </div>
      ) : null}

      {!costReported ? (
        <div className="muted-note" style={{ marginBottom: 8 }}>
          Aucun coût remonté. Faites renvoyer <code>model</code>, <code>tokens_in</code>,{' '}
          <code>tokens_out</code> et <code>cost_usd</code> par vos workflows n8n pour
          suivre la dépense réelle.
        </div>
      ) : null}

      {usage.byAgent.map((entry) => (
        <ListRow
          key={entry.agentSlug}
          title={agentName(entry.agentSlug)}
          meta={`${entry.runs} exécution${entry.runs > 1 ? 's' : ''} · ${formatCompact(
            entry.tokensIn + entry.tokensOut,
          )} tokens`}
          trailing={
            <div className="amount">{entry.costUsd > 0 ? formatUsd(entry.costUsd) : '—'}</div>
          }
        />
      ))}

      {usage.truncated ? (
        <div className="muted-note">
          Volume élevé : seules les 2 000 dernières exécutions sont comptées. Les
          chiffres ci-dessus sont donc minorés.
        </div>
      ) : null}
    </div>
  );
}
