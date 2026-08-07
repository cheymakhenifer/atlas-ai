'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';

import { ORGANISATION_COOKIE, ORGANISATION_COOKIE_MAX_AGE } from '@/lib/constants';
import { createClient } from '@/lib/supabase/server';

/**
 * Change l'organisation active.
 * L'appartenance est revérifiée côté serveur : on ne fait jamais confiance à
 * l'identifiant envoyé par le client.
 */
export async function switchOrganisation(organisationId: string): Promise<void> {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return;

  const { data: membership } = await supabase
    .from('memberships')
    .select('id')
    .eq('user_id', user.id)
    .eq('organisation_id', organisationId)
    .maybeSingle();

  if (!membership) return;

  cookies().set(ORGANISATION_COOKIE, organisationId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ORGANISATION_COOKIE_MAX_AGE,
  });

  revalidatePath('/', 'layout');
}
