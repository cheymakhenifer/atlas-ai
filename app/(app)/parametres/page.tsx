import type { Metadata } from 'next';

import { MembersCard } from '@/components/settings/members-card';
import { MemoryCard } from '@/components/settings/memory-card';
import { UsageCard } from '@/components/settings/usage-card';
import { ProfileForm } from '@/components/settings/profile-form';
import { SignOutButton } from '@/components/settings/sign-out-button';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { PageHeader } from '@/components/ui/page-header';
import { SectionHead } from '@/components/ui/section-head';
import { Tag } from '@/components/ui/tag';
import { getMemories, getMonthlyUsage, getOrganisationMembers } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Paramètres — Atlas AI' };

export default async function ParametresPage() {
  const { organisation, organisations, profile, email, role } = await requireSessionContext();
  const [members, memories, usage] = await Promise.all([
    getOrganisationMembers(organisation.id),
    getMemories(organisation.id),
    getMonthlyUsage(organisation.id),
  ]);
  const canForget = role === 'owner' || role === 'admin';

  return (
    <>
      <PageHeader
        title="Paramètres"
        chip={organisation.name}
        subtitle="Profil, organisation et accès"
        action={<SignOutButton />}
      />

      <div className="grid two-col">
        <Card>
          <SectionHead title="Votre profil" />
          <ProfileForm profile={profile} email={email} />
        </Card>

        <Card>
          <SectionHead title="Organisation active" />
          <ListRow
            title={organisation.name}
            meta={`Identifiant : ${organisation.slug}`}
            trailing={<Tag tone="blue">{role}</Tag>}
          />
          {organisations
            .filter((entry) => entry.organisation.id !== organisation.id)
            .map((entry) => (
              <ListRow
                key={entry.organisation.id}
                title={entry.organisation.name}
                meta="Accessible depuis le sélecteur d'organisation"
                trailing={<Tag tone="neutral">{entry.role}</Tag>}
              />
            ))}
        </Card>
      </div>

      <div style={{ marginTop: 14 }}>
        <Card>
          <SectionHead
            title="Consommation du mois"
            aside={<span className="list-meta">Coût réel de vos agents</span>}
          />
          <UsageCard usage={usage} />
        </Card>
      </div>

      <div style={{ marginTop: 14 }}>
        <Card>
          <SectionHead
            title={`Mémoire de vos agents (${memories.length})`}
            aside={
              <span className="list-meta">
                Ce que l&apos;équipe sait de votre entreprise
              </span>
            }
          />
          <MemoryCard memories={memories} canForget={canForget} />
        </Card>
      </div>

      <div style={{ marginTop: 14 }}>
        <MembersCard members={members} />
      </div>
    </>
  );
}
