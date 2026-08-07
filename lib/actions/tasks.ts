'use server';

import { revalidatePath } from 'next/cache';

import { delegateTask } from '@/lib/agents/delegation';
import { dispatchAgentTurn } from '@/lib/agents/engine';
import { getAgentPresentation } from '@/lib/agents';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { requireSessionContext } from '@/lib/session';

/** Rôles autorisés à confier du travail aux agents et à trancher. */
const DECIDING_ROLES = ['owner', 'admin'] as const;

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

    // Erreur inattendue : l'utilisateur reçoit un message neutre (on n'expose
    // jamais le détail d'une erreur SQL), mais la cause part dans les logs
    // serveur — sans quoi ce genre de panne serait indiagnosticable.
    console.error('[decide_task] échec inattendu', {
      code: error.code,
      message: error.message,
      taskId,
    });
    return { error: 'La décision n’a pas pu être enregistrée.' };
  }

  revalidatePath('/', 'layout');
  return { notice: decision === 'approve' ? 'Tâche validée.' : 'Tâche refusée.' };
}

export interface TaskRequestState {
  error?: string;
  notice?: string;
}

/**
 * Le dirigeant confie une tâche à un agent.
 *
 * Passe par `create_agent_task()` avec le client d'administration, parce que
 * cette fonction porte les garde-fous anti-boucle et n'est pas exposée aux
 * sessions utilisateur. Le contrôle d'accès est fait ici, explicitement :
 * seul un propriétaire ou un administrateur de l'organisation ACTIVE peut
 * déclencher du travail, et l'organisation vient du contexte de session,
 * jamais du formulaire.
 */
export async function requestAgentTask(
  _previousState: TaskRequestState,
  formData: FormData,
): Promise<TaskRequestState> {
  const title = String(formData.get('title') ?? '').trim();
  const agentSlug = String(formData.get('agent_slug') ?? '').trim();

  if (!title) {
    return { error: 'Décrivez ce que vous voulez confier à cet agent.' };
  }
  if (title.length > 200) {
    return { error: 'Titre trop long (200 caractères maximum).' };
  }

  const presentation = getAgentPresentation(agentSlug);
  if (!presentation) {
    return { error: 'Agent inconnu.' };
  }

  const { organisation, userId, role } = await requireSessionContext();

  if (!DECIDING_ROLES.includes(role as (typeof DECIDING_ROLES)[number])) {
    return { error: "Seul un administrateur de l'organisation peut confier une tâche." };
  }

  const admin = createAdminClient();

  const { data: task, error } = await admin.rpc('create_agent_task', {
    p_organisation_id: organisation.id,
    p_title: title,
    p_description: String(formData.get('description') ?? '').trim() || null,
    p_assigned_agent: presentation.slug,
    p_created_by_user: userId,
    p_requires_validation: formData.get('requires_validation') === 'on',
  });

  if (error || !task) {
    if (error?.message === 'TOO_MANY_OPEN_TASKS') {
      return { error: 'Trop de tâches ouvertes. Traitez-en avant d’en créer de nouvelles.' };
    }
    return { error: "La tâche n'a pas pu être créée." };
  }

  const delegation = await delegateTask(task);

  revalidatePath(presentation.href);
  revalidatePath('/dashboard');

  if (delegation.error) {
    return { error: `Tâche enregistrée, mais l’agent n’a pas pu être déclenché : ${delegation.error}` };
  }

  return { notice: `${presentation.fallbackName} s’en occupe.` };
}

/**
 * Demande au CEO une synthèse de la situation.
 *
 * Remplace un bouton qui ne faisait rien. La consigne est explicite pour que la
 * réponse soit utilisable telle quelle par un dirigeant pressé.
 */
export async function requestCeoSynthesis(): Promise<void> {
  const { organisation, userId } = await requireSessionContext();

  const prompt =
    'Fais-moi une synthèse de la situation : ce qui avance, ce qui bloque, ' +
    'et les décisions que tu attends de moi. Sois bref et hiérarchise.';

  const supabase = createClient();
  const { data: inserted } = await supabase
    .from('chat_messages')
    .insert({
      organisation_id: organisation.id,
      user_id: userId,
      agent_slug: 'ceo',
      role: 'user',
      content: prompt,
    })
    .select('id')
    .single();

  await dispatchAgentTurn({
    organisationId: organisation.id,
    agentSlug: 'ceo',
    message: prompt,
    requestedBy: userId,
    trigger: 'chat',
    excludeMessageId: inserted?.id,
  });

  revalidatePath('/ceo');
}
