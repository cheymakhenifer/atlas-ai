import { AgentListCard } from '@/components/agents/agent-list-card';
import { ListRow } from '@/components/ui/list-row';
import { Tag } from '@/components/ui/tag';
import { TaskDecision } from '@/components/tasks/task-decision';
import { AGENTS } from '@/lib/agents';
import { taskStatusLabel, taskStatusTone } from '@/lib/format';
import type { TaskRow } from '@/types';

interface TaskListProps {
  title: string;
  tasks: TaskRow[];
  emptyMessage: string;
  /** Affiche les boutons Valider / Refuser (file de validation du dirigeant). */
  withDecision?: boolean;
  /** Masque le nom de l'agent : inutile sur la page de cet agent. */
  hideAssignee?: boolean;
}

function assigneeName(slug: string | null): string | null {
  if (!slug) return null;
  return slug in AGENTS ? AGENTS[slug as keyof typeof AGENTS].fallbackName : slug;
}

/** Détail secondaire d'une tâche : qui la traite, et ce qu'elle a produit. */
function taskMeta(task: TaskRow, hideAssignee: boolean): string | undefined {
  const parts: string[] = [];

  const assignee = hideAssignee ? null : assigneeName(task.assigned_agent);
  if (assignee) parts.push(assignee);
  if (task.priority === 'urgent' || task.priority === 'high') {
    parts.push(task.priority === 'urgent' ? 'Urgent' : 'Priorité haute');
  }
  if (task.result) parts.push(task.result);
  else if (task.description) parts.push(task.description);

  return parts.length ? parts.join(' — ') : undefined;
}

/** Liste de tâches, réutilisée par le tableau de bord et les pages agent. */
export function TaskList({
  title,
  tasks,
  emptyMessage,
  withDecision = false,
  hideAssignee = false,
}: TaskListProps) {
  return (
    <AgentListCard title={title} isEmpty={tasks.length === 0} emptyMessage={emptyMessage}>
      <>
        {tasks.map((task) => (
          <ListRow
            key={task.id}
            title={task.title}
            meta={taskMeta(task, hideAssignee)}
            trailing={
              withDecision ? (
                <TaskDecision taskId={task.id} />
              ) : (
                <Tag tone={taskStatusTone(task.status)}>{taskStatusLabel(task.status)}</Tag>
              )
            }
          />
        ))}
      </>
    </AgentListCard>
  );
}
