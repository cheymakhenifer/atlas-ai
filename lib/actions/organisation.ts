'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { ORGANISATION_COOKIE, ORGANISATION_COOKIE_MAX_AGE } from '@/lib/constants';
import { createClient } from '@/lib/supabase/server';

export interface CreateOrganisationState {
  error?: string;
}

/**
 * Messages d'erreur remontés par `create_organisation()` (migration 0001).
 * La fonction SQL lève des codes stables ; la traduction reste côté application.
 */
const CREATE_ERRORS: Record<string, string> = {
  AUTH_REQUIRED: 'Session expirée. Reconnectez-vous.',
  NAME_REQUIRED: "Indiquez le nom de votre entreprise.",
  NAME_TOO_LONG: 'Le nom ne peut pas dépasser 120 caractères.',
  ORGANISATION_LIMIT_REACHED:
    'Vous avez atteint la limite de 5 organisations. Contactez-nous pour en créer davantage.',
  SLUG_UNAVAILABLE: 'Ce nom est déjà très utilisé. Essayez une variante.',
};

/** Écrit le cookie d'organisation active. Appelant responsable de la vérification. */
function setActiveOrganisationCookie(organisationId: string): void {
  cookies().set(ORGANISATION_COOKIE, organisationId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ORGANISATION_COOKIE_MAX_AGE,
  });
}

/**
 * Crée l'organisation du dirigeant et l'y rattache comme propriétaire.
 *
 * Toute la logique sensible est dans la fonction SQL `create_organisation()` :
 * l'organisation, le `membership` propriétaire et l'équipe d'agents sont créés
 * dans une seule transaction. L'application ne fait que traduire le résultat.
 */
export async function createOrganisation(
  _previousState: CreateOrganisationState,
  formData: FormData,
): Promise<CreateOrganisationState> {
  const name = String(formData.get('name') ?? '').trim();

  if (!name) {
    return { error: CREATE_ERRORS.NAME_REQUIRED };
  }
  if (name.length > 120) {
    return { error: CREATE_ERRORS.NAME_TOO_LONG };
  }

  const supabase = createClient();
  const { data: organisationId, error } = await supabase.rpc('create_organisation', {
    p_name: name,
  });

  if (error) {
    return {
      error:
        CREATE_ERRORS[error.message] ??
        "La création de l'organisation a échoué. Réessayez dans un instant.",
    };
  }

  if (!organisationId) {
    return { error: "La création de l'organisation n'a renvoyé aucun identifiant." };
  }

  setActiveOrganisationCookie(organisationId);
  revalidatePath('/', 'layout');
  redirect('/dashboard');
}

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

  setActiveOrganisationCookie(organisationId);
  revalidatePath('/', 'layout');
}
