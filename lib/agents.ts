import type { AgentPresentation, AgentSlug } from '@/types';

/**
 * Configuration d'affichage des agents : couleurs, initiales, route.
 * Ce n'est pas de la donnée métier — les noms, statuts et descriptions réels
 * viennent de la table `agents` dans Supabase. On garde ici uniquement ce qui
 * relève du design system, pour que la base ne stocke pas de classes CSS.
 *
 * Le `slug` est la clé de jointure entre la base, la route et ce registre.
 */
export const AGENTS: Record<AgentSlug, AgentPresentation> = {
  ceo: {
    slug: 'ceo',
    href: '/ceo',
    fallbackName: 'CEO IA',
    initials: 'CO',
    orbClassName: 'orb-ceo',
  },
  juridique: {
    slug: 'juridique',
    href: '/juridique',
    fallbackName: 'Manager Juridique',
    initials: 'MJ',
    orbClassName: 'orb-legal',
  },
  commercial: {
    slug: 'commercial',
    href: '/commercial',
    fallbackName: 'Manager Commercial',
    initials: 'MC',
    orbClassName: 'orb-sales',
  },
  marketing: {
    slug: 'marketing',
    href: '/marketing',
    fallbackName: 'Manager Marketing',
    initials: 'MM',
    orbClassName: 'orb-marketing',
  },
  finance: {
    slug: 'finance',
    href: '/finance',
    fallbackName: 'Manager Finance',
    initials: 'MF',
    orbClassName: 'orb-finance',
  },
  rh: {
    slug: 'rh',
    href: '/rh',
    fallbackName: 'Manager RH',
    initials: 'RH',
    orbClassName: 'orb-hr',
  },
  assistant: {
    slug: 'assistant',
    href: '/assistant',
    fallbackName: 'Assistant Exécutif',
    initials: 'AE',
    orbClassName: 'orb-exec',
  },
  commandes: {
    slug: 'commandes',
    href: '/commandes',
    fallbackName: 'Manager Commandes',
    initials: 'MCo',
    orbClassName: 'orb-orders',
  },
};

/**
 * Ordre d'affichage dans la barre latérale.
 * Aligné sur `agent_templates.position` (migration 0001) : le CEO en premier,
 * puis les managers métier, puis l'assistant et les commandes.
 */
export const AGENT_ORDER: AgentSlug[] = [
  'ceo',
  'juridique',
  'commercial',
  'marketing',
  'finance',
  'rh',
  'assistant',
  'commandes',
];

export function isAgentSlug(value: string): value is AgentSlug {
  return value in AGENTS;
}

export function getAgentPresentation(slug: string): AgentPresentation | null {
  return isAgentSlug(slug) ? AGENTS[slug] : null;
}
