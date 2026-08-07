import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionHead } from '@/components/ui/section-head';
import { formatRelativeTime, toneColor } from '@/lib/format';
import type { ActivityRow } from '@/types';

interface ActivityFeedProps {
  activities: ActivityRow[];
}

/** Flux d'activité des agents. */
export function ActivityFeed({ activities }: ActivityFeedProps) {
  return (
    <Card>
      <SectionHead title="Activité récente" aside={<span className="section-link">Tout voir</span>} />
      {activities.length === 0 ? (
        <EmptyState message="Aucune action enregistrée pour le moment." />
      ) : (
        <div className="stack">
          {activities.map((activity) => (
            <div className="activity-item" key={activity.id}>
              <div className="act-dot" style={{ background: toneColor(activity.tone) }} />
              <div>
                <div className="act-text">{activity.message}</div>
                <div className="act-time">{formatRelativeTime(activity.created_at)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
