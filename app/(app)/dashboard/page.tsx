import type { Metadata } from 'next';

import { ActivityFeed } from '@/components/dashboard/activity-feed';
import { AgentStatusList } from '@/components/dashboard/agent-status-list';
import { KpiRow } from '@/components/dashboard/kpi-row';
import { PageHeader } from '@/components/ui/page-header';
import { formatLongDate } from '@/lib/format';
import { getActivities, getAgents, getMetrics } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: "Vue d'ensemble — Atlas AI" };

export default async function DashboardPage() {
  const { organisation } = await requireSessionContext();

  const [metrics, activities, agents] = await Promise.all([
    getMetrics(organisation.id),
    getActivities(organisation.id, 5),
    getAgents(organisation.id),
  ]);

  const activeAgents = agents.filter((agent) => agent.status !== 'idle').length;

  return (
    <>
      <PageHeader
        title="Vue d'ensemble"
        chip={organisation.name}
        subtitle={`${formatLongDate()} — ${activeAgents} agent${activeAgents > 1 ? 's' : ''} actif${
          activeAgents > 1 ? 's' : ''
        }`}
        showSearch
      />

      <KpiRow metrics={metrics} />

      <div className="grid two-col">
        <ActivityFeed activities={activities} />
        <AgentStatusList agents={agents} />
      </div>
    </>
  );
}
