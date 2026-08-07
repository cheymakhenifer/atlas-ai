import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ListRow } from '@/components/ui/list-row';
import { SectionHead } from '@/components/ui/section-head';
import { Tag } from '@/components/ui/tag';
import { TaskRequestForm } from '@/components/tasks/task-request-form';
import { taskStatusLabel, taskStatusTone } from '@/lib/format';
import type { TaskRow } from '@/types';

interface AgentTaskPanelProps {
  agentSlug: string;
  agentName: string;
  tasks: TaskRow[];
  /** Le dirigeant peut-il confier du travail ? (propriétaire ou administrateur) */
  canDelegate: boolean;
}

/**
 * File de travail d'un agent, avec le moyen de lui en confier.
 *
 * Réunit la saisie et la liste dans une seule carte : l'utilisateur voit
 * immédiatement l'effet de ce qu'il vient de demander.
 */
export function AgentTaskPanel({
  agentSlug,
  agentName,
  tasks,
  canDelegate,
}: AgentTaskPanelProps) {
  return (
    <Card style={{ marginTop: 14 }}>
      <SectionHead title="Sa file de travail" />

      {canDelegate ? <TaskRequestForm agentSlug={agentSlug} agentName={agentName} /> : null}

      {tasks.length === 0 ? (
        <EmptyState
          message={
            canDelegate
              ? "Rien en cours. Confiez-lui quelque chose ci-dessus, ou demandez au CEO de s'en occuper."
              : 'Aucune tâche confiée à cet agent pour l’instant.'
          }
        />
      ) : (
        <div style={{ marginTop: 4 }}>
          {tasks.map((task) => (
            <ListRow
              key={task.id}
              title={task.title}
              meta={task.result ?? task.description ?? undefined}
              trailing={<Tag tone={taskStatusTone(task.status)}>{taskStatusLabel(task.status)}</Tag>}
            />
          ))}
        </div>
      )}
    </Card>
  );
}
