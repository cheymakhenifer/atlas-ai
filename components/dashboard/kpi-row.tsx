import { Card } from '@/components/ui/card';
import type { MetricRow } from '@/types';

interface KpiRowProps {
  metrics: MetricRow[];
}

/**
 * Bandeau d'indicateurs. Les valeurs sont pré-formatées en base.
 *
 * Rien n'est rendu tant qu'aucun indicateur n'existe : une carte « aucun
 * indicateur configuré » occupe la meilleure place de l'écran pour ne rien
 * dire. Le bandeau réapparaîtra quand un connecteur alimentera `metrics`.
 */
export function KpiRow({ metrics }: KpiRowProps) {
  if (metrics.length === 0) {
    return null;
  }

  return (
    <div className="grid kpi-row">
      {metrics.map((metric) => (
        <Card key={metric.id}>
          <div className="kpi-label">{metric.label}</div>
          <div className="kpi-value">{metric.value}</div>
          {metric.delta_label ? (
            <div
              className={
                metric.delta_direction === 'neutral'
                  ? 'kpi-delta'
                  : `kpi-delta ${metric.delta_direction}`
              }
            >
              {metric.delta_label}
            </div>
          ) : null}
        </Card>
      ))}
    </div>
  );
}
