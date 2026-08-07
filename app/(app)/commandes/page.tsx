import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { ListRow } from '@/components/ui/list-row';
import { Tag } from '@/components/ui/tag';
import { AgentTaskPanel } from '@/components/tasks/agent-task-panel';
import { getAgentBySlug, getOrders, getTasksForAgent } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Manager Commandes — Atlas AI' };

const SLUG = 'commandes';

export default async function CommandesPage() {
  const { organisation, role } = await requireSessionContext();
  const canDelegate = role === 'owner' || role === 'admin';

  const [agent, orders, tasks] = await Promise.all([
    getAgentBySlug(organisation.id, SLUG),
    getOrders(organisation.id),
    getTasksForAgent(organisation.id, SLUG),
  ]);

  return (
    <>
      <AgentHero
        slug={SLUG}
        agent={agent}
      />

      {/* Masqué tant qu'aucune donnée réelle n'alimente cette table :
          un écran vide qui promet un contenu dessert le produit.
          Réapparaît automatiquement dès qu'un connecteur l'alimente. */}
      {orders.length > 0 ? (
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
      ) : null}


      <AgentTaskPanel
        agentSlug={SLUG}
        agentName={agent?.name ?? 'Manager Commandes'}
        tasks={tasks}
        canDelegate={canDelegate}
      />

      <AgentConversation
        slug={SLUG}
        agentName={agent?.name ?? 'Manager Commandes'}
      />
    </>
  );
}
