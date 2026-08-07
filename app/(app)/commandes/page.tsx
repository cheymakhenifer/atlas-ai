import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { Button } from '@/components/ui/button';
import { ListRow } from '@/components/ui/list-row';
import { Tag } from '@/components/ui/tag';
import { TaskList } from '@/components/tasks/task-list';
import { getAgentBySlug, getOrders, getTasksForAgent } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Manager Commandes — Atlas AI' };

const SLUG = 'commandes';

export default async function CommandesPage() {
  const { organisation } = await requireSessionContext();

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


      <div style={{ marginTop: 14 }}>
        <TaskList
          title="Sa file de travail"
          tasks={tasks}
          emptyMessage="Aucune tâche confiée à cet agent pour l'instant."
          hideAssignee
        />
      </div>

      <AgentConversation
        slug={SLUG}
        agentName={agent?.name ?? 'Manager Commandes'}
      />
    </>
  );
}
