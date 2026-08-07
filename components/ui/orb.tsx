import { getAgentPresentation } from '@/lib/agents';

interface OrbProps {
  /** Slug de l'agent : détermine le dégradé et les initiales. */
  slug: string;
  /** Grand format utilisé dans les en-têtes de page agent. */
  hero?: boolean;
}

/** Pastille colorée identifiant un agent (`.orb`). */
export function Orb({ slug, hero = false }: OrbProps) {
  const presentation = getAgentPresentation(slug);
  const classes = ['orb', presentation?.orbClassName, hero ? 'hero-orb' : null]
    .filter(Boolean)
    .join(' ');

  return <div className={classes}>{presentation?.initials ?? slug.slice(0, 2).toUpperCase()}</div>;
}
