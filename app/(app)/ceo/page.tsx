import type { Metadata } from 'next';

import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { AgentChat } from '@/components/chat/agent-chat';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ListRow } from '@/components/ui/list-row';
import { Orb } from '@/components/ui/orb';
import { SectionHead } from '@/components/ui/section-head';
import { Tag } from '@/components/ui/tag';
import { formatTime } from '@/lib/format';
import { getAgentBySlug, getChatMessages, getDecisions, getManagerReports } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'CEO IA — Atlas AI' };

const SLUG = 'ceo';

export default async function CeoPage() {
  const { organisation, userId } = await requireSessionContext();

  const [agent, decisions, reports, messages] = await Promise.all([
    getAgentBySlug(organisation.id, SLUG),
    getDecisions(organisation.id),
    getManagerReports(organisation.id),
    getChatMessages(organisation.id, userId, SLUG),
  ]);

  return (
    <>
      <AgentHero
        slug={SLUG}
        agent={agent}
        actions={
          <>
            <Button>Historique</Button>
            <Button variant="primary">Demander une synthèse</Button>
          </>
        }
      />

      <div className="grid two-col">
        <AgentListCard
          title="Décisions proposées"
          isEmpty={decisions.length === 0}
          emptyMessage="Aucune décision en attente d'arbitrage."
        >
          <>
            {decisions.map((decision) => (
              <ListRow
                key={decision.id}
                title={decision.title}
                meta={decision.rationale ?? undefined}
                trailing={<Tag tone={decision.tone}>{decision.status_label}</Tag>}
              />
            ))}
          </>
        </AgentListCard>

        <Card>
          <SectionHead title="Rapports des managers" />
          {reports.length === 0 ? (
            <EmptyState message="Aucun rapport reçu aujourd'hui." />
          ) : (
            <div className="stack">
              {reports.map((report) => (
                <div className="agent-row" key={report.id}>
                  <Orb slug={report.agent_slug} />
                  <div>
                    <div className="agent-name">{report.label}</div>
                    <div className="agent-status">Reçu à {formatTime(report.received_at)}</div>
                  </div>
                  <Badge variant={report.is_read ? 'live' : 'idle'}>
                    {report.is_read ? 'Lu' : 'Non lu'}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card style={{ marginTop: 14 }}>
        <SectionHead title="Parler au CEO IA" />
        <AgentChat agentSlug={SLUG} messages={messages} />
      </Card>
    </>
  );
}
