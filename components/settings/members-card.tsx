import { AgentListCard } from '@/components/agents/agent-list-card';
import { ListRow } from '@/components/ui/list-row';
import { Tag } from '@/components/ui/tag';
import type { OrganisationMember } from '@/lib/queries/organisations';

const ROLE_LABEL: Record<string, string> = {
  owner: 'Propriétaire',
  admin: 'Administrateur',
  member: 'Membre',
  viewer: 'Lecture seule',
};

interface MembersCardProps {
  members: OrganisationMember[];
}

/** Liste des membres de l'organisation active. */
export function MembersCard({ members }: MembersCardProps) {
  return (
    <AgentListCard
      title="Membres"
      isEmpty={members.length === 0}
      emptyMessage="Invitez vos collaborateurs pour leur donner accès à cette organisation."
    >
      <>
        {members.map(({ membership, profile }) => (
          <ListRow
            key={membership.id}
            title={profile?.full_name ?? 'Membre sans profil'}
            meta={profile?.job_title ?? undefined}
            trailing={<Tag tone="blue">{ROLE_LABEL[membership.role] ?? membership.role}</Tag>}
          />
        ))}
      </>
    </AgentListCard>
  );
}
