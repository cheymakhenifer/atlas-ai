import { createClient } from '@/lib/supabase/server';
import { unwrapList } from '@/lib/queries/helpers';
import type { MembershipRow, ProfileRow } from '@/types';

interface MembershipRecord extends MembershipRow {
  user_id: string;
}

export interface OrganisationMember {
  membership: MembershipRow;
  profile: ProfileRow | null;
}

/** Membres d'une organisation, pour la page Paramètres. */
export async function getOrganisationMembers(
  organisationId: string,
): Promise<OrganisationMember[]> {
  const supabase = createClient();

  const memberships = unwrapList<MembershipRecord>(
    await supabase
      .from('memberships')
      .select('*')
      .eq('organisation_id', organisationId)
      .order('created_at', { ascending: true }),
    'membres',
  );

  if (memberships.length === 0) return [];

  const profiles = unwrapList<ProfileRow>(
    await supabase
      .from('profiles')
      .select('*')
      .in(
        'id',
        memberships.map((membership) => membership.user_id),
      ),
    'profils',
  );

  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));

  return memberships.map((membership) => ({
    membership,
    profile: profileById.get(membership.user_id) ?? null,
  }));
}
