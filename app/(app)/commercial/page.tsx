import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { Button } from '@/components/ui/button';
import { ListRow } from '@/components/ui/list-row';
import { TaskList } from '@/components/tasks/task-list';
import { formatAmount } from '@/lib/format';
import { getAgentBySlug, getDeals, getTasksForAgent } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Manager Commercial — Atlas AI' };

const SLUG = 'commercial';

export default async function CommercialPage() {
  const { organisation } = await requireSessionContext();

  const [agent, deals, tasks] = await Promise.all([
    getAgentBySlug(organisation.id, SLUG),
    getDeals(organisation.id),
    getTasksForAgent(organisation.id, SLUG),
  ]);

  return (
    <>
      <AgentHero
        slug={SLUG}
        agent={agent}
        actions={
          <>
            <Button>Pipeline complet</Button>
            <Button variant="primary">+ Nouveau lead</Button>
          </>
        }
      />

      <AgentListCard
        title="Pipeline"
        isEmpty={deals.length === 0}
        emptyMessage="Aucune opportunité en cours. Ajoutez un lead pour démarrer."
      >
        <>
          {deals.map((deal) => (
            <ListRow
              key={deal.id}
              title={deal.name}
              meta={deal.stage_label ?? undefined}
              trailing={
                <div className="amount">{formatAmount(deal.amount_cents, deal.currency)}</div>
              }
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
        agentName={agent?.name ?? 'Manager Commercial'}
      />
    </>
  );
}
