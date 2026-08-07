'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';

export interface ProfileFormState {
  error?: string;
  notice?: string;
}

/** Met à jour le profil de l'utilisateur connecté (page Paramètres). */
export async function updateProfile(
  _previousState: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'Session expirée. Reconnectez-vous.' };
  }

  const fullName = String(formData.get('full_name') ?? '').trim();
  const jobTitle = String(formData.get('job_title') ?? '').trim();

  const { error } = await supabase.from('profiles').upsert({
    id: user.id,
    full_name: fullName || null,
    job_title: jobTitle || null,
  } as never);

  if (error) {
    return { error: 'Enregistrement impossible. Réessayez.' };
  }

  revalidatePath('/', 'layout');
  return { notice: 'Profil enregistré.' };
}
