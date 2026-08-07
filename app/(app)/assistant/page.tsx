import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { Button } from '@/components/ui/button';
import { ListRow } from '@/components/ui/list-row';
import { Tag } from '@/components/ui/tag';
import { formatTime } from '@/lib/format';
import { getAgentBySlug, getExecutiveItems } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Assistant Exécutif — Atlas AI' };

const SLUG = 'assistant';

export default async function AssistantPage() {
  const { organisation } = await requireSessionContext();

  const [agent, items] = await Promise.all([
    getAgentBySlug(organisation.id, SLUG),
    getExecutiveItems(organisation.id),
  ]);

  return (
    <>
      <AgentHero
        slug={SLUG}
        agent={agent}
        actions={
          <>
            <Button>Boîte mail</Button>
            <Button variant="primary">+ Planifier</Button>
          </>
        }
      />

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

      <AgentConversation
        slug={SLUG}
        agentName={agent?.name ?? 'Assistant Exécutif'}
      />
    </>
  );
}
