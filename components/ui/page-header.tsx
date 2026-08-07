import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** Puce d'organisation affichée à côté du titre. */
  chip?: string;
  /** Contenu aligné à droite : bouton d'action, badge… */
  action?: ReactNode;
}

/** En-tête de page (`.topbar`). */
export function PageHeader({ title, subtitle, chip, action }: PageHeaderProps) {
  return (
    <div className="topbar">
      <div>
        <div className="page-title">
          {title}
          {chip ? <span className="org-chip">{chip}</span> : null}
        </div>
        {subtitle ? <div className="page-sub">{subtitle}</div> : null}
      </div>
      {action}
    </div>
  );
}
