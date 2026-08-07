import type { ReactNode } from 'react';

interface ListRowProps {
  title: ReactNode;
  meta?: ReactNode;
  /** Contenu aligné à droite : tag, montant, action. */
  trailing?: ReactNode;
}

/** Ligne de liste réutilisée par toutes les pages agent (`.list-row`). */
export function ListRow({ title, meta, trailing }: ListRowProps) {
  return (
    <div className="list-row">
      <div>
        <div className="list-title">{title}</div>
        {meta ? <div className="list-meta">{meta}</div> : null}
      </div>
      {trailing}
    </div>
  );
}
