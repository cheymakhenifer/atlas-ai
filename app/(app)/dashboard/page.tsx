import type { Metadata } from 'next';

import { ActivityFeed } from '@/components/dashboard/activity-feed';
import { AgentStatusList } from '@/components/dashboard/agent-status-list';
import { KpiRow } from '@/components/dashboard/kpi-row';
import { TaskList } from '@/components/tasks/task-list';
import { PageHeader } from '@/components/ui/page-header';
import { formatLongDate } from '@/lib/format';
import {
  getActivities,
  getAgents,
  getMetrics,
  getOpenTasks,
  getPendingValidations,
} from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: "Vue d'ensemble — Atlas AI" };

export default async function DashboardPage() {
  const { organisation } = await requireSessionContext();

  const [metrics, activities, agents, validations, openTasks] = await Promise.all([
    getMetrics(organisation.id),
    getActivities(organisation.id, 5),
    getAgents(organisation.id),
    getPendingValidations(organisation.id),
    getOpenTasks(organisation.id, 6),
  ]);

  // « Actif » signifie qu'un agent travaille. `attention` demande une action de
  // votre part : ce n'est pas la même chose, on ne le compte donc pas ici.
  const activeAgents = agents.filter((agent) => agent.status === 'active').length;

  // Le travail déjà présenté à la validation n'a pas à réapparaître en cours.
  const workInProgress = openTasks.filter((task) => task.status !== 'waiting_validation');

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

      {/* Ce qui attend VOTRE décision passe avant tout le reste. */}
      {validations.length > 0 ? (
        <div style={{ marginBottom: 14 }}>
          <TaskList
            title={`En attente de votre validation (${validations.length})`}
            tasks={validations}
            emptyMessage=""
            withDecision
          />
        </div>
      ) : null}

      <div className="grid two-col">
        <ActivityFeed activities={activities} />
        <AgentStatusList agents={agents} />
      </div>

      <div style={{ marginTop: 14 }}>
        <TaskList
          title="Travail en cours"
          tasks={workInProgress}
          emptyMessage="Aucune tâche en cours. Demandez au CEO IA de s'occuper de quelque chose."
        />
      </div>
    </>
  );
}
