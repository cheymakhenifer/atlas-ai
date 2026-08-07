import { cache } from 'react';
import { redirect } from 'next/navigation';

import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export interface PlatformAdminContext {
  userId: string;
  email: string | null;
}

/**
 * Le compte connecté est-il super-administrateur ?
 *
 * L'appel passe par `is_platform_admin()` avec la session de l'utilisateur :
 * c'est la base qui tranche, pas une variable d'environnement ni une liste
 * codée en dur. Mémoïsé par requête.
 */
export const getPlatformAdmin = cache(async (): Promise<PlatformAdminContext | null> => {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: isAdmin } = await supabase.rpc('is_platform_admin');
  if (!isAdmin) return null;

  return { userId: user.id, email: user.email ?? null };
});

/** Variante stricte : renvoie vers l'application si le compte n'est pas habilité. */
export async function requirePlatformAdmin(): Promise<PlatformAdminContext> {
  const admin = await getPlatformAdmin();
  if (!admin) {
    // Pas de 403 explicite : on ne révèle pas l'existence de la console.
    redirect('/dashboard');
  }
  return admin;
}

/**
 * Journalise une consultation.
 *
 * Écrit avec le `service_role` : un super-administrateur ne peut ni effacer
 * ni falsifier sa propre trace depuis l'application.
 */
export async function auditAdminAccess(
  adminUserId: string,
  action: string,
  organisationId: string | null = null,
  detail: Record<string, unknown> = {},
): Promise<void> {
  const client = createAdminClient();
  const { error } = await client.from('admin_audit_log').insert({
    admin_user_id: adminUserId,
    organisation_id: organisationId,
    action,
    detail,
  });

  if (error) {
    // Une trace manquante est un incident : on le signale sans bloquer la page.
    console.error('[audit] écriture impossible', { action, message: error.message });
  }
}
