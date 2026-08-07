import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { ORGANISATION_COOKIE } from '@/lib/constants';
import { createClient } from '@/lib/supabase/server';
import type { MembershipRow, OrganisationMembership, SessionContext } from '@/types';

/**
 * Résout le contexte de la requête : utilisateur connecté, organisations
 * auxquelles il appartient, et organisation active.
 *
 * L'organisation active vient d'un cookie, mais elle est toujours revalidée
 * contre les `memberships` : un identifiant forgé côté client ne donne accès
 * à rien. La RLS reste la ligne de défense finale côté base.
 *
 * `cache()` garantit une seule exécution par requête, même si plusieurs
 * composants l'appellent.
 */
export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [{ data: memberships }, { data: profile }] = await Promise.all([
    supabase.from('memberships').select('organisation_id, role').eq('user_id', user.id),
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
  ]);

  const typedMemberships = (memberships ?? []) as MembershipRow[];

  if (typedMemberships.length === 0) {
    // Compte valide mais rattaché à aucune organisation : l'appelant affiche
    // l'écran d'accueil correspondant.
    return null;
  }

  const { data: organisations } = await supabase
    .from('organisations')
    .select('*')
    .in(
      'id',
      typedMemberships.map((membership) => membership.organisation_id),
    )
    .order('name');

  const organisationRows = (organisations ?? []) as Array<{ id: string; name: string; slug: string; created_at: string }>;

  if (organisationRows.length === 0) {
    return null;
  }

  const roleByOrganisation = new Map(
    typedMemberships.map((membership) => [membership.organisation_id, membership.role]),
  );

  const available: OrganisationMembership[] = organisationRows.map((organisation) => ({
    organisation: organisation as SessionContext['organisation'],
    role: roleByOrganisation.get(organisation.id) ?? 'member',
  }));

  const requestedId = cookies().get(ORGANISATION_COOKIE)?.value;
  const current =
    available.find((entry) => entry.organisation.id === requestedId) ?? available[0]!;

  return {
    userId: user.id,
    email: user.email ?? null,
    profile: profile ?? null,
    organisation: current.organisation,
    role: current.role,
    organisations: available,
  };
});

/**
 * Variante stricte pour les pages qui ne savent rien afficher sans organisation.
 * Renvoie vers l'onboarding, seul écran capable de résoudre l'absence
 * d'organisation.
 */
export async function requireSessionContext(): Promise<SessionContext> {
  const context = await getSessionContext();
  if (!context) {
    redirect('/onboarding');
  }
  return context;
}

/** Raccourci pour les requêtes : identifiant de l'organisation active. */
export async function getCurrentOrganisationId(): Promise<string> {
  const { organisation } = await requireSessionContext();
  return organisation.id;
}
