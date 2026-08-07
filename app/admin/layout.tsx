import Link from 'next/link';
import type { Route } from 'next';

import { requirePlatformAdmin } from '@/lib/admin/session';

/**
 * Console de plateforme Atlas.
 *
 * Hors du groupe `(app)` : ce n'est pas l'application d'un client, et elle ne
 * doit ni charger le contexte multi-tenant ni afficher la barre latérale
 * métier. Le garde est ici, une seule fois, pour toutes les pages enfants.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();

  return (
    <div className="admin-shell">
      <header className="admin-bar">
        <div className="brand" style={{ padding: 0 }}>
          <div className="brand-mark" />
          <div>
            <div className="brand-name">Atlas</div>
            <div className="brand-sub">Console plateforme</div>
          </div>
        </div>
        <nav className="admin-nav">
          <Link href={'/admin' as Route} className="nav-item">Clients</Link>
          <Link href={'/admin/prompts' as Route} className="nav-item">Prompts</Link>
          <Link href={'/dashboard' as Route} className="nav-item">← Mon espace</Link>
        </nav>
      </header>
      <main className="main">{children}</main>
    </div>
  );
}
