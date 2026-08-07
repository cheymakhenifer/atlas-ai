import type { Metadata } from 'next';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { getIntegrations } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';
import type { IntegrationStatus } from '@/types/database';

export const metadata: Metadata = { title: 'Intégrations — Atlas AI' };

const BADGE_VARIANT: Record<IntegrationStatus, 'live' | 'idle' | 'attention'> = {
  connected: 'live',
  planned: 'idle',
  error: 'attention',
};

export default async function IntegrationsPage() {
  const { organisation } = await requireSessionContext();
  const integrations = await getIntegrations(organisation.id);

  return (
    <>
      <PageHeader
        title="Intégrations"
        subtitle="Les services connectés à vos agents"
      />

      {integrations.length === 0 ? (
        <Card>
          <EmptyState message="Vos agents fonctionnent déjà via n8n. Les connecteurs directs (Gmail, Drive, Shopify, Stripe, Slack) arrivent — ils apparaîtront ici." />
        </Card>
      ) : (
        <div className="grid kpi-row" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          {integrations.map((integration) => (
            <Card key={integration.id}>
              <div className="kpi-label">{integration.name}</div>
              {integration.description ? (
                <div className="agent-status" style={{ marginTop: 8 }}>
                  {integration.description}
                </div>
              ) : null}
              <Badge
                variant={BADGE_VARIANT[integration.status]}
                style={{ marginLeft: 0, marginTop: 10, display: 'inline-block' }}
              >
                {integration.status_label}
              </Badge>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
