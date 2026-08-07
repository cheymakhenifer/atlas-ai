'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';
import { env } from '@/lib/env';
import { requireSessionContext } from '@/lib/session';

export interface ChatFormState {
  error?: string;
  success?: string;
}

interface N8NReply {
  reply?: string;
}

/**
 * Enregistre le message de l'utilisateur pour un agent donné.
 *
 * Point d'accroche des workflows : c'est ici que sera déclenché l'appel n8n qui
 * produira la réponse de l'agent. Tant qu'il n'existe pas, seul le message
 * utilisateur est persisté.
 */
export async function sendChatMessage(
  _previousState: ChatFormState,
  formData: FormData,
): Promise<ChatFormState> {
  const content = String(formData.get('content') ?? '').trim();
  const agentSlug = String(formData.get('agent_slug') ?? '');

  if (!content || !agentSlug) {
    return { error: 'Message vide.' };
  }

  const { organisation, userId } = await requireSessionContext();
  const supabase = createClient();

  const { error: userMessageError } = await supabase.from('chat_messages').insert({
    organisation_id: organisation.id,
    user_id: userId,
    agent_slug: agentSlug,
    role: 'user' as const,
    content,
  } as never);

  if (userMessageError) {
    return { error: "Le message utilisateur n'a pas pu être enregistré." };
  }

  if (agentSlug !== 'ceo') {
    revalidatePath(`/${agentSlug}`);
    return { success: 'Message enregistré.' };
  }

  const webhookUrl = env.n8nCeoWebhookUrl;
  if (!webhookUrl) {
    return { error: 'Le webhook n8n du CEO IA n’est pas configuré.' };
  }

  let n8nReply: N8NReply | null = null;
  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: content,
        agent_slug: agentSlug,
        organisation_id: organisation.id,
        user_id: userId,
      }),
    });

    if (!response.ok) {
      throw new Error(`n8n a répondu avec le statut ${response.status}`);
    }

    n8nReply = (await response.json()) as N8NReply;
    console.log('Réponse n8n reçue :', n8nReply);
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Échec de la communication avec n8n.',
    };
  }

  const reply = n8nReply?.reply?.trim();
  if (!reply) {
    return { error: 'Le webhook n8n n’a pas retourné de réponse exploitable.' };
  }

  const { error: assistantMessageError } = await supabase.from('chat_messages').insert({
    organisation_id: organisation.id,
    user_id: userId,
    agent_slug: agentSlug,
    role: 'assistant' as const,
    content: reply,
  } as never);

  if (assistantMessageError) {
    return { error: 'Le message de réponse n’a pas pu être enregistré.' };
  }

  revalidatePath('/ceo');
  return { success: 'Réponse enregistrée.' };
}
