import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { AgentTaskPanel } from '@/components/tasks/agent-task-panel';
import { getAgentBySlug, getTasksForAgent } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Manager Finance — Atlas AI' };

const SLUG = 'finance';

/**
 * Manager Finance.
 *
 * Aucune table métier dédiée pour l'instant : la trésorerie et la facturation
 * arriveront par les connecteurs Stripe et Shopify. La page expose donc l'agent
 * et son travail en cours, alimentés par le moteur.
 */
export default async function FinancePage() {
  const { organisation, role } = await requireSessionContext();
  const canDelegate = role === 'owner' || role === 'admin';
  const [agent, tasks] = await Promise.all([
    getAgentBySlug(organisation.id, SLUG),
    getTasksForAgent(organisation.id, SLUG),
  ]);

  return (
    <>
      <AgentHero slug={SLUG} agent={agent} />

      <AgentListCard
        title="Suivi financier"
        isEmpty
        emptyMessage="Connectez Stripe ou Shopify depuis Intégrations pour que le Manager Finance suive votre trésorerie."
      >
        <></>
      </AgentListCard>


      <AgentTaskPanel
        agentSlug={SLUG}
        agentName={agent?.name ?? 'Manager Finance'}
        tasks={tasks}
        canDelegate={canDelegate}
      />

      <AgentConversation
        slug={SLUG}
        agentName={agent?.name ?? 'Manager Finance'}
      />
    </>
  );
}
