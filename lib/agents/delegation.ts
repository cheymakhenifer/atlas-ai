import 'server-only';

import { dispatchAgentTurn } from '@/lib/agents/engine';
import { isAgentSlug } from '@/lib/agents';
import { createAdminClient } from '@/lib/supabase/admin';
import type { TaskRow } from '@/types';

/**
 * Délégation d'une tâche à un manager.
 *
 * C'est le mécanisme qui distingue Atlas d'un chatbot : le CEO ne se contente
 * pas de répondre au dirigeant, il crée du travail et le confie à un manager
 * qu'Atlas déclenche immédiatement. Le dirigeant ne parle qu'au CEO.
 *
 * Les garde-fous anti-boucle (profondeur, auto-assignation, plafond de tâches
 * ouvertes) sont en base, dans `create_agent_task` : ils s'appliquent quel que
 * soit l'appelant.
 */

/**
 * Compose la consigne envoyée au manager.
 *
 * Volontairement explicite : l'agent doit comprendre qu'il exécute une tâche,
 * pas qu'il bavarde. Le format reste lisible par un humain, ce qui aide au
 * débogage des workflows.
 */
function buildDelegationBrief(task: TaskRow, fromAgent: string | null): string {
  const lines = [
    `Tâche qui t'est confiée${fromAgent ? ` par « ${fromAgent} »` : ''}.`,
    '',
    `Titre : ${task.title}`,
  ];

  if (task.description) lines.push(`Contexte : ${task.description}`);
  lines.push(`Priorité : ${task.priority}`);
  if (task.due_at) lines.push(`Échéance : ${task.due_at}`);
  if (task.requires_validation) {
    lines.push('Cette tâche demande la validation du dirigeant : prépare, ne déclenche rien.');
  }

  lines.push(
    '',
    'Exécute cette tâche dans ton périmètre et réponds uniquement par son résultat,',
    "prêt à être lu par le dirigeant. Si une information indispensable te manque,",
    'dis précisément laquelle.',
  );

  return lines.join('\n');
}

export interface DelegationResult {
  dispatched: boolean;
  runId?: string | null;
  error?: string;
}

/**
 * Déclenche le manager en charge d'une tâche.
 *
 * Ne lève jamais : une délégation qui échoue marque la tâche en échec et
 * remonte l'erreur, mais ne fait pas tomber la requête appelante.
 */
export async function delegateTask(
  task: TaskRow,
  fromAgentName: string | null = null,
): Promise<DelegationResult> {
  if (!task.assigned_agent) {
    return { dispatched: false };
  }

  // Un slug inconnu ne doit pas déclencher un appel réseau inutile.
  if (!isAgentSlug(task.assigned_agent)) {
    const admin = createAdminClient();
    await admin.rpc('update_agent_task', {
      p_task_id: task.id,
      p_status: 'failed',
      p_result: `Agent inconnu : « ${task.assigned_agent} ».`,
    });
    return { dispatched: false, error: `Agent inconnu : « ${task.assigned_agent} ».` };
  }

  const admin = createAdminClient();

  // La tâche passe en cours AVANT le déclenchement : si le processus s'arrête
  // entre les deux, l'état visible reste cohérent avec ce qui a été tenté.
  await admin.rpc('update_agent_task', { p_task_id: task.id, p_status: 'in_progress' });

  const result = await dispatchAgentTurn({
    organisationId: task.organisation_id,
    agentSlug: task.assigned_agent,
    message: buildDelegationBrief(task, fromAgentName),
    // Aucun utilisateur : le travail d'un manager n'atterrit pas dans une
    // conversation, il devient le résultat de la tâche.
    requestedBy: null,
    trigger: 'delegation',
    task: {
      id: task.id,
      title: task.title,
      description: task.description,
      priority: task.priority,
      due_at: task.due_at,
    },
  });

  if (result.error) {
    return { dispatched: false, runId: result.runId, error: result.error };
  }

  return { dispatched: true, runId: result.runId };
}
