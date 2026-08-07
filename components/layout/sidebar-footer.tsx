'use client';

import { useOrganisation } from '@/hooks/use-organisation';

/** Pied de barre latérale : identité de l'utilisateur connecté. */
export function SidebarFooter() {
  const { profile } = useOrganisation();

  return (
    <div className="sidebar-foot">
      <div className="avatar" />
      <div>
        <div className="foot-name">{profile?.full_name ?? 'Votre profil'}</div>
        <div className="foot-role">{profile?.job_title ?? 'Rôle à compléter'}</div>
      </div>
    </div>
  );
}
