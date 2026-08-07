import type { ReactNode } from 'react';

import { Orb } from '@/components/ui/orb';
import { getAgentPresentation } from '@/lib/agents';
import type { AgentRow } from '@/types';

interface AgentHeroProps {
  slug: string;
  /** Agent tel qu'enregistré en base ; absent tant qu'il n'est pas activé. */
  agent: AgentRow | null;
  /** Boutons d'action à droite. */
  actions?: ReactNode;
}

/** En-tête d'une page agent (`.panel-hero`). */
export function AgentHero({ slug, agent, actions }: AgentHeroProps) {
  const presentation = getAgentPresentation(slug);

  return (
    <div className="panel-hero">
      <Orb slug={slug} hero />
      <div>
        <div className="hero-title">{agent?.name ?? presentation?.fallbackName ?? 'Agent'}</div>
        {agent?.description ? <div className="hero-sub">{agent.description}</div> : null}
      </div>
      {actions ? <div className="hero-actions">{actions}</div> : null}
    </div>
  );
}
