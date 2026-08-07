import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Orb } from '@/components/ui/orb';
import { SectionHead } from '@/components/ui/section-head';
import { agentBadgeClassName, agentStatusLabel } from '@/lib/format';
import type { AgentRow } from '@/types';

interface AgentStatusListProps {
  agents: AgentRow[];
}

/** Statut de chaque agent de l'organisation. */
export function AgentStatusList({ agents }: AgentStatusListProps) {
  return (
    <Card>
      <SectionHead title="Statut des agents" />
      {agents.length === 0 ? (
        <EmptyState message="Aucun agent activé. Ajoutez-les depuis les paramètres." />
      ) : (
        <div className="stack">
          {agents.map((agent) => (
            <div className="agent-row" key={agent.id}>
              <Orb slug={agent.slug} />
              <div>
                <div className="agent-name">{agent.name}</div>
                {agent.status_label ? <div className="agent-status">{agent.status_label}</div> : null}
              </div>
              <span className={agentBadgeClassName(agent.status)}>
                {agentStatusLabel(agent.status)}
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
