import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { RequestSynthesisButton } from '@/components/agents/request-synthesis-button';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ListRow } from '@/components/ui/list-row';
import { Orb } from '@/components/ui/orb';
import { SectionHead } from '@/components/ui/section-head';
import { Tag } from '@/components/ui/tag';
import { AgentTaskPanel } from '@/components/tasks/agent-task-panel';
import { formatTime } from '@/lib/format';
import { getAgentBySlug, getDecisions, getManagerReports, getTasksForAgent } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'CEO IA — Atlas AI' };

const SLUG = 'ceo';

export default async function CeoPage() {
  const { organisation, role } = await requireSessionContext();
  const canDelegate = role === 'owner' || role === 'admin';

  const [agent, decisions, reports, tasks] = await Promise.all([
    getAgentBySlug(organisation.id, SLUG),
    getDecisions(organisation.id),
    getManagerReports(organisation.id),
    getTasksForAgent(organisation.id, SLUG),
  ]);

  return (
    <>
      <AgentHero
        slug={SLUG}
        agent={agent}
        actions={canDelegate ? <RequestSynthesisButton /> : undefined}
      />

      {/* Masqués tant qu'aucun workflow ne les alimente. */}
      {decisions.length > 0 || reports.length > 0 ? (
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
      ) : null}


      <AgentTaskPanel
        agentSlug={SLUG}
        agentName={agent?.name ?? 'CEO IA'}
        tasks={tasks}
        canDelegate={canDelegate}
      />

      <AgentConversation
        slug={SLUG}
        agentName={agent?.name ?? 'CEO IA'}
        title="Parler au CEO IA"
      />
    </>
  );
}
