import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { ListRow } from '@/components/ui/list-row';
import { Tag } from '@/components/ui/tag';
import { AgentTaskPanel } from '@/components/tasks/agent-task-panel';
import { formatTime } from '@/lib/format';
import { getAgentBySlug, getExecutiveItems, getTasksForAgent } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Assistant Exécutif — Atlas AI' };

const SLUG = 'assistant';

export default async function AssistantPage() {
  const { organisation, role } = await requireSessionContext();
  const canDelegate = role === 'owner' || role === 'admin';

  const [agent, items, tasks] = await Promise.all([
    getAgentBySlug(organisation.id, SLUG),
    getExecutiveItems(organisation.id),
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
      {items.length > 0 ? (
        <AgentListCard
          title="Aujourd'hui"
          isEmpty={items.length === 0}
          emptyMessage="Rien de prévu. Connectez un agenda pour alimenter cette vue."
        >
          <>
            {items.map((item) => (
              <ListRow
                key={item.id}
                title={
                  item.scheduled_at ? `${formatTime(item.scheduled_at)} — ${item.title}` : item.title
                }
                meta={item.summary ?? undefined}
                trailing={<Tag tone={item.tone}>{item.status_label}</Tag>}
              />
            ))}
          </>
        </AgentListCard>
      ) : null}


      <AgentTaskPanel
        agentSlug={SLUG}
        agentName={agent?.name ?? 'Assistant Exécutif'}
        tasks={tasks}
        canDelegate={canDelegate}
      />

      <AgentConversation
        slug={SLUG}
        agentName={agent?.name ?? 'Assistant Exécutif'}
      />
    </>
  );
}
