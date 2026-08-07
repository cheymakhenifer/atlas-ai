import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { Button } from '@/components/ui/button';
import { ListRow } from '@/components/ui/list-row';
import { Tag } from '@/components/ui/tag';
import { getAgentBySlug, getOrders } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Manager Commandes — Atlas AI' };

const SLUG = 'commandes';

export default async function CommandesPage() {
  const { organisation } = await requireSessionContext();

  const [agent, orders] = await Promise.all([
    getAgentBySlug(organisation.id, SLUG),
    getOrders(organisation.id),
  ]);

  return (
    <>
      <AgentHero
        slug={SLUG}
        agent={agent}
        actions={
          <>
            <Button>Facturation</Button>
            <Button variant="primary">+ Nouvelle commande</Button>
          </>
        }
      />

      <AgentListCard
        title="Commandes en cours"
        isEmpty={orders.length === 0}
        emptyMessage="Aucune commande en cours."
      >
        <>
          {orders.map((order) => (
            <ListRow
              key={order.id}
              title={`${order.reference} — ${order.customer}`}
              meta={order.summary ?? undefined}
              trailing={<Tag tone={order.tone}>{order.status_label}</Tag>}
            />
          ))}
        </>
      </AgentListCard>

      <AgentConversation
        slug={SLUG}
        agentName={agent?.name ?? 'Manager Commandes'}
      />
    </>
  );
}
