import { DEFAULT_LIST_LIMIT } from '@/lib/constants';
import { createClient } from '@/lib/supabase/server';
import { unwrapList } from '@/lib/queries/helpers';
import { OPEN_TASK_STATUSES, type TaskRow } from '@/types/database';

/** Tâches en attente de la décision du dirigeant. Priorité absolue à l'écran. */
export async function getPendingValidations(organisationId: string): Promise<TaskRow[]> {
  const supabase = createClient();

  const result = await supabase
    .from('tasks')
    .select('*')
    .eq('organisation_id', organisationId)
    .eq('status', 'waiting_validation')
    .order('created_at', { ascending: true });

  return unwrapList<TaskRow>(result, 'validations');
}

/** Travail en cours, tous agents confondus. */
export async function getOpenTasks(
  organisationId: string,
  limit = DEFAULT_LIST_LIMIT,
): Promise<TaskRow[]> {
  const supabase = createClient();

  const result = await supabase
    .from('tasks')
    .select('*')
    .eq('organisation_id', organisationId)
    .in('status', [...OPEN_TASK_STATUSES])
    .order('created_at', { ascending: false })
    .limit(limit);

  return unwrapList<TaskRow>(result, 'tâches');
}

/** File de travail d'un agent : sa page montre ce qu'il a réellement à faire. */
export async function getTasksForAgent(
  organisationId: string,
  agentSlug: string,
  limit = DEFAULT_LIST_LIMIT,
): Promise<TaskRow[]> {
  const supabase = createClient();

  const result = await supabase
    .from('tasks')
    .select('*')
    .eq('organisation_id', organisationId)
    .eq('assigned_agent', agentSlug)
    .order('created_at', { ascending: false })
    .limit(limit);

  return unwrapList<TaskRow>(result, 'tâches de l’agent');
}
