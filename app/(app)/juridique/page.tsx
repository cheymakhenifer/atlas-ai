import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { Button } from '@/components/ui/button';
import { ListRow } from '@/components/ui/list-row';
import { Tag } from '@/components/ui/tag';
import { TaskList } from '@/components/tasks/task-list';
import { getAgentBySlug, getContracts, getTasksForAgent } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Manager Juridique — Atlas AI' };

const SLUG = 'juridique';

export default async function JuridiquePage() {
  const { organisation } = await requireSessionContext();

  const [agent, contracts, tasks] = await Promise.all([
    getAgentBySlug(organisation.id, SLUG),
    getContracts(organisation.id),
    getTasksForAgent(organisation.id, SLUG),
  ]);

  return (
    <>
      <AgentHero
        slug={SLUG}
        agent={agent}
        actions={
          <>
            <Button>Modèles de clauses</Button>
            <Button variant="primary">+ Nouveau contrat</Button>
          </>
        }
      />

      <AgentListCard
        title="Contrats suivis"
        isEmpty={contracts.length === 0}
        emptyMessage="Aucun contrat suivi. Ajoutez-en un pour lancer la veille juridique."
      >
        <>
          {contracts.map((contract) => (
            <ListRow
              key={contract.id}
              title={contract.title}
              meta={contract.summary ?? undefined}
              trailing={<Tag tone={contract.tone}>{contract.status_label}</Tag>}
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
        agentName={agent?.name ?? 'Manager Juridique'}
      />
    </>
  );
}
