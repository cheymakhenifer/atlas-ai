'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';
import { requireSessionContext } from '@/lib/session';

export interface ForgetState {
  error?: string;
}

/**
 * Le dirigeant supprime un souvenir.
 *
 * Passe par la session utilisateur : c'est la policy `agent_memories_delete`
 * qui vérifie en base que la personne est administratrice de l'organisation
 * propriétaire du souvenir. Aucun contournement possible depuis le client.
 */
export async function forgetMemory(
  _previousState: ForgetState,
  formData: FormData,
): Promise<ForgetState> {
  const memoryId = String(formData.get('memory_id') ?? '').trim();
  if (!memoryId) {
    return { error: 'Souvenir introuvable.' };
  }

  await requireSessionContext();
  const supabase = createClient();

  const { error } = await supabase.from('agent_memories').delete().eq('id', memoryId);

  if (error) {
    console.error('[forgetMemory] échec', { code: error.code, message: error.message, memoryId });
    return { error: 'Ce souvenir n’a pas pu être supprimé.' };
  }

  revalidatePath('/parametres');
  return {};
}
