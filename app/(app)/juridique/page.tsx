import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { ListRow } from '@/components/ui/list-row';
import { Tag } from '@/components/ui/tag';
import { AgentTaskPanel } from '@/components/tasks/agent-task-panel';
import { getAgentBySlug, getContracts, getTasksForAgent } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Manager Juridique — Atlas AI' };

const SLUG = 'juridique';

export default async function JuridiquePage() {
  const { organisation, role } = await requireSessionContext();
  const canDelegate = role === 'owner' || role === 'admin';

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
      />

      {/* Masqué tant qu'aucune donnée réelle n'alimente cette table :
          un écran vide qui promet un contenu dessert le produit.
          Réapparaît automatiquement dès qu'un connecteur l'alimente. */}
      {contracts.length > 0 ? (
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
      ) : null}


      <AgentTaskPanel
        agentSlug={SLUG}
        agentName={agent?.name ?? 'Manager Juridique'}
        tasks={tasks}
        canDelegate={canDelegate}
      />

      <AgentConversation
        slug={SLUG}
        agentName={agent?.name ?? 'Manager Juridique'}
      />
    </>
  );
}
