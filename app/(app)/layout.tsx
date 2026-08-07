import { OrganisationProvider } from '@/components/layout/organisation-provider';
import { Sidebar } from '@/components/layout/sidebar';
import { SignOutButton } from '@/components/settings/sign-out-button';
import { getAgents } from '@/lib/queries';
import { getSessionContext } from '@/lib/session';

/**
 * Coquille de l'application authentifiée.
 * Résout une seule fois le contexte multi-tenant et le partage à l'arbre.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const context = await getSessionContext();

  if (!context) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <div className="page-title">Aucune organisation</div>
          <div className="page-sub">
            Votre compte n&apos;est rattaché à aucune organisation. Demandez une invitation à un
            administrateur Atlas AI.
          </div>
          <div style={{ marginTop: 18 }}>
            <SignOutButton />
          </div>
        </div>
      </div>
    );
  }

  const agents = await getAgents(context.organisation.id);

  return (
    <OrganisationProvider
      organisation={context.organisation}
      organisations={context.organisations}
      profile={context.profile}
      userId={context.userId}
    >
      <div className="shell">
        <Sidebar agents={agents} />
        <main className="main">{children}</main>
      </div>
    </OrganisationProvider>
  );
}
