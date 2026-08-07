import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import type { MetricRow } from '@/types';

interface KpiRowProps {
  metrics: MetricRow[];
}

/** Bandeau d'indicateurs. Les valeurs sont pré-formatées en base. */
export function KpiRow({ metrics }: KpiRowProps) {
  if (metrics.length === 0) {
    return (
      <Card>
        <EmptyState message="Aucun indicateur configuré pour cette organisation." />
      </Card>
    );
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
