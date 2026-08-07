import { redirect } from 'next/navigation';

import { OrganisationProvider } from '@/components/layout/organisation-provider';
import { RealtimeBridge } from '@/components/layout/realtime-bridge';
import { Sidebar } from '@/components/layout/sidebar';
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

  const agents = await getAgents(context.organisation.id);

  return (
    <OrganisationProvider
      organisation={context.organisation}
      organisations={context.organisations}
      profile={context.profile}
      userId={context.userId}
    >
      <RealtimeBridge />
      <div className="shell">
        <Sidebar agents={agents} />
        <main className="main">{children}</main>
      </div>
    </OrganisationProvider>
  );
}
