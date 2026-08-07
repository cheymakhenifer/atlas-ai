import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { Button } from '@/components/ui/button';
import { ListRow } from '@/components/ui/list-row';
import { Tag } from '@/components/ui/tag';
import { TaskList } from '@/components/tasks/task-list';
import { getAgentBySlug, getCampaigns, getTasksForAgent } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Manager Marketing — Atlas AI' };

const SLUG = 'marketing';

export default async function MarketingPage() {
  const { organisation } = await requireSessionContext();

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
        actions={
          <>
            <Button>Calendrier éditorial</Button>
            <Button variant="primary">+ Nouvelle campagne</Button>
          </>
        }
      />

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
        agentName={agent?.name ?? 'Manager Marketing'}
      />
    </>
  );
}
