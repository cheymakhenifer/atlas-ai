import type { ReactNode } from 'react';

import { SearchField } from '@/components/ui/search-field';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** Puce d'organisation affichée à côté du titre. */
  chip?: string;
  /** Remplace le champ de recherche par défaut. */
  action?: ReactNode;
  showSearch?: boolean;
}

/** En-tête de page (`.topbar`). */
export function PageHeader({ title, subtitle, chip, action, showSearch = false }: PageHeaderProps) {
  return (
    <div className="topbar">
      <div>
        <div className="page-title">
          {title}
          {chip ? <span className="org-chip">{chip}</span> : null}
        </div>
        {subtitle ? <div className="page-sub">{subtitle}</div> : null}
      </div>
      {action ?? (showSearch ? <SearchField /> : null)}
    </div>
  );
}
