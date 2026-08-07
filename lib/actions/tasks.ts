'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';
import { requireSessionContext } from '@/lib/session';

export interface TaskDecisionState {
  error?: string;
  notice?: string;
}

/**
 * Décision du dirigeant sur une tâche en attente de validation.
 *
 * L'appel passe par la session de l'utilisateur, pas par le client
 * d'administration : c'est `decide_task()` qui vérifie en base que la personne
 * connectée est bien administratrice de l'organisation concernée. Un membre
 * simple ne peut donc pas valider le travail des agents, même en forgeant la
 * requête.
 */
export async function decideTask(
  _previousState: TaskDecisionState,
  formData: FormData,
): Promise<TaskDecisionState> {
  const taskId = String(formData.get('task_id') ?? '').trim();
  const decision = String(formData.get('decision') ?? '').trim();

  if (!taskId) {
    return { error: 'Tâche introuvable.' };
  }
  if (decision !== 'approve' && decision !== 'reject') {
    return { error: 'Décision invalide.' };
  }

  await requireSessionContext();
  const supabase = createClient();

  const { error } = await supabase.rpc('decide_task', {
    p_task_id: taskId,
    p_approve: decision === 'approve',
  });

  if (error) {
    if (error.message === 'FORBIDDEN') {
      return { error: "Seul un administrateur de l'organisation peut valider une tâche." };
    }
    if (error.message === 'TASK_NOT_FOUND') {
      return { error: 'Cette tâche n’existe plus.' };
    }
    return { error: 'La décision n’a pas pu être enregistrée.' };
  }

  revalidatePath('/', 'layout');
  return { notice: decision === 'approve' ? 'Tâche validée.' : 'Tâche refusée.' };
}
