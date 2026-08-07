import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentTaskPanel } from '@/components/tasks/agent-task-panel';
import { getAgentBySlug, getTasksForAgent } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Manager RH — Atlas AI' };

const SLUG = 'rh';

/**
 * Manager RH.
 *
 * Comme Finance, pas de table métier dédiée à ce stade : le recrutement et les
 * contrats de travail passeront par les documents et les connecteurs.
 */
export default async function RhPage() {
  const { organisation, role } = await requireSessionContext();
  const canDelegate = role === 'owner' || role === 'admin';
  const [agent, tasks] = await Promise.all([
    getAgentBySlug(organisation.id, SLUG),
    getTasksForAgent(organisation.id, SLUG),
  ]);

  return (
    <>
      <AgentHero slug={SLUG} agent={agent} />



      <AgentTaskPanel
        agentSlug={SLUG}
        agentName={agent?.name ?? 'Manager RH'}
        tasks={tasks}
        canDelegate={canDelegate}
      />

      <AgentConversation
        slug={SLUG}
        agentName={agent?.name ?? 'Manager RH'}
      />
    </>
  );
}
