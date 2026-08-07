import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { ListRow } from '@/components/ui/list-row';
import { AgentTaskPanel } from '@/components/tasks/agent-task-panel';
import { formatAmount } from '@/lib/format';
import { getAgentBySlug, getDeals, getTasksForAgent } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Manager Commercial — Atlas AI' };

const SLUG = 'commercial';

export default async function CommercialPage() {
  const { organisation, role } = await requireSessionContext();
  const canDelegate = role === 'owner' || role === 'admin';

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
      />

      {/* Masqué tant qu'aucune donnée réelle n'alimente cette table :
          un écran vide qui promet un contenu dessert le produit.
          Réapparaît automatiquement dès qu'un connecteur l'alimente. */}
      {deals.length > 0 ? (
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
      ) : null}


      <AgentTaskPanel
        agentSlug={SLUG}
        agentName={agent?.name ?? 'Manager Commercial'}
        tasks={tasks}
        canDelegate={canDelegate}
      />

      <AgentConversation
        slug={SLUG}
        agentName={agent?.name ?? 'Manager Commercial'}
      />
    </>
  );
}
