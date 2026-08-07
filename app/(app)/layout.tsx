import { redirect } from 'next/navigation';

import { OrganisationProvider } from '@/components/layout/organisation-provider';
import { RealtimeBridge } from '@/components/layout/realtime-bridge';
import { Sidebar } from '@/components/layout/sidebar';
import { getPlatformAdmin } from '@/lib/admin/session';
import { getAgents } from '@/lib/queries';
import { getSessionContext } from '@/lib/session';

/**
 * Coquille de l'application authentifiée.
 * Résout une seule fois le contexte multi-tenant et le partage à l'arbre.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const context = await getSessionContext();

  // Compte valide mais sans organisation : on envoie créer la sienne.
  // `/onboarding` est hors de ce groupe de routes, donc hors de ce layout :
  // aucune boucle de redirection possible.
  if (!context) {
    redirect('/onboarding');
  }

  // Une seule requête supplémentaire, mémoïsée : la console reste découvrable
  // sans être devinable par un compte ordinaire.
  const [agents, platformAdmin] = await Promise.all([
    getAgents(context.organisation.id),
    getPlatformAdmin(),
  ]);

  return (
    <OrganisationProvider
      organisation={context.organisation}
      organisations={context.organisations}
      profile={context.profile}
      userId={context.userId}
    >
      <RealtimeBridge />
      <div className="shell">
        <Sidebar agents={agents} isPlatformAdmin={platformAdmin !== null} />
        <main className="main">{children}</main>
      </div>
    </OrganisationProvider>
  );
}
