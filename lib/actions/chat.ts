'use server';

import { revalidatePath } from 'next/cache';

import { dispatchAgentTurn, MAX_MESSAGE_LENGTH } from '@/lib/agents/engine';
import { getAgentPresentation } from '@/lib/agents';
import { createClient } from '@/lib/supabase/server';
import { requireSessionContext } from '@/lib/session';

export interface ChatFormState {
  error?: string;
  /** Exécution déclenchée, pour que l'interface affiche l'attente. */
  runId?: string;
}

/**
 * Envoie un message à un agent.
 *
 * Le message de l'utilisateur est écrit avec SA session : la RLS s'applique.
 * Le déclenchement du moteur passe ensuite par `dispatchAgentTurn`, qui trace
 * l'exécution et appelle n8n.
 *
 * L'action ne bloque plus sur la réflexion de l'agent : soit n8n répond dans la
 * foulée, soit il rappelle `/api/webhooks/n8n` et le temps réel affiche la
 * réponse à son arrivée.
 */
export async function sendChatMessage(
  _previousState: ChatFormState,
  formData: FormData,
): Promise<ChatFormState> {
  const content = String(formData.get('content') ?? '').trim();
  const agentSlug = String(formData.get('agent_slug') ?? '').trim();

  if (!content) {
    return { error: 'Écrivez un message.' };
  }

  if (content.length > MAX_MESSAGE_LENGTH) {
    return { error: `Message trop long (${MAX_MESSAGE_LENGTH} caractères maximum).` };
  }

  // Le slug vient du formulaire : il est validé contre le registre plutôt que
  // repris tel quel. Sans cela, n'importe quelle valeur atterrissait en base et
  // dans `revalidatePath`.
  const presentation = getAgentPresentation(agentSlug);
  if (!presentation) {
    return { error: 'Agent inconnu.' };
  }

  const { organisation, userId } = await requireSessionContext();
  const supabase = createClient();

  const { data: inserted, error: insertError } = await supabase
    .from('chat_messages')
    .insert({
      organisation_id: organisation.id,
      user_id: userId,
      agent_slug: presentation.slug,
      role: 'user',
      content,
    })
    .select('id')
    .single();

  if (insertError || !inserted) {
    return { error: "Votre message n'a pas pu être enregistré." };
  }

  const result = await dispatchAgentTurn({
    organisationId: organisation.id,
    agentSlug: presentation.slug,
    message: content,
    requestedBy: userId,
    trigger: 'chat',
    // Déjà écrit ci-dessus : il ne doit pas repartir dans l'historique.
    excludeMessageId: inserted.id,
  });

  revalidatePath(presentation.href);

  if (result.error) {
    return { error: result.error, runId: result.runId ?? undefined };
  }

  return { runId: result.runId ?? undefined };
}
