import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { CreateOrganisationForm } from '@/components/onboarding/create-organisation-form';
import { SignOutButton } from '@/components/settings/sign-out-button';
import { AGENTS, AGENT_ORDER } from '@/lib/agents';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Bienvenue — Atlas AI' };

/**
 * Création de la première organisation.
 *
 * Volontairement hors du groupe `(app)` : le layout authentifié redirige ici
 * quand l'utilisateur n'a pas d'organisation. Placer cette page à l'intérieur
 * du groupe créerait une boucle de redirection.
 */
export default async function OnboardingPage() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  // Déjà rattaché à une organisation : rien à faire ici.
  const { data: membership } = await supabase
    .from('memberships')
    .select('organisation_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();

  if (membership) {
    redirect('/dashboard');
  }

  return (
    <div className="auth-shell">
      <div className="auth-card" style={{ maxWidth: 460 }}>
        <div className="brand" style={{ padding: '0 0 18px' }}>
          <div className="brand-mark" />
          <div>
            <div className="brand-name">Atlas AI</div>
            <div className="brand-sub">Operating System IA</div>
          </div>
        </div>

        <div className="section-title">Créons votre entreprise</div>
        <div className="page-sub">
          Atlas installe immédiatement votre équipe de {AGENT_ORDER.length} agents. Vous parlerez
          principalement au CEO — il coordonne les autres.
        </div>

        <CreateOrganisationForm />

        <div className="onboarding-team">
          {AGENT_ORDER.map((slug) => (
            <span className="onboarding-chip" key={slug}>
              <span className={`onboarding-dot ${AGENTS[slug].orbClassName}`} />
              {AGENTS[slug].fallbackName}
            </span>
          ))}
        </div>

        <div style={{ marginTop: 18 }}>
          <SignOutButton />
        </div>
      </div>
    </div>
  );
}
