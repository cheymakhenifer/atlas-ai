import type { ReactNode } from 'react';

interface SectionHeadProps {
  title: string;
  /** Élément aligné à droite : lien « Tout voir », badge, compteur… */
  aside?: ReactNode;
}

export function SectionHead({ title, aside }: SectionHeadProps) {
  return (
    <div className="section-head">
      <div className="section-title">{title}</div>
      {aside}
    </div>
  );
}
