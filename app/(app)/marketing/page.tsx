import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { ListRow } from '@/components/ui/list-row';
import { Tag } from '@/components/ui/tag';
import { AgentTaskPanel } from '@/components/tasks/agent-task-panel';
import { getAgentBySlug, getCampaigns, getTasksForAgent } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Manager Marketing — Atlas AI' };

const SLUG = 'marketing';

export default async function MarketingPage() {
  const { organisation, role } = await requireSessionContext();
  const canDelegate = role === 'owner' || role === 'admin';

  const [agent, campaigns, tasks] = await Promise.all([
    getAgentBySlug(organisation.id, SLUG),
    getCampaigns(organisation.id),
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
      {campaigns.length > 0 ? (
        <AgentListCard
          title="Campagnes"
          isEmpty={campaigns.length === 0}
          emptyMessage="Aucune campagne enregistrée pour cette organisation."
        >
          <>
            {campaigns.map((campaign) => (
              <ListRow
                key={campaign.id}
                title={campaign.name}
                meta={campaign.summary ?? undefined}
                trailing={<Tag tone={campaign.tone}>{campaign.status_label}</Tag>}
              />
            ))}
          </>
        </AgentListCard>
      ) : null}


      <AgentTaskPanel
        agentSlug={SLUG}
        agentName={agent?.name ?? 'Manager Marketing'}
        tasks={tasks}
        canDelegate={canDelegate}
      />

      <AgentConversation
        slug={SLUG}
        agentName={agent?.name ?? 'Manager Marketing'}
      />
    </>
  );
}
