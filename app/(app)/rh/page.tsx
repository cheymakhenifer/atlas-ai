import type { Metadata } from 'next';

import { AgentConversation } from '@/components/agents/agent-conversation';
import { AgentHero } from '@/components/agents/agent-hero';
import { AgentListCard } from '@/components/agents/agent-list-card';
import { getAgentBySlug } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Manager RH — Atlas AI' };

const SLUG = 'rh';

/**
 * Manager RH.
 *
 * Comme Finance, pas de table métier dédiée à ce stade : le recrutement et les
 * contrats de travail passeront par les documents et les connecteurs.
 */
export default async function RhPage() {
  const { organisation } = await requireSessionContext();
  const agent = await getAgentBySlug(organisation.id, SLUG);

  return (
    <>
      <AgentHero slug={SLUG} agent={agent} />

      <AgentListCard
        title="Suivi RH"
        isEmpty
        emptyMessage="Demandez au CEO de lancer un recrutement ou de préparer un contrat : le Manager RH prendra le relais."
      >
        <></>
      </AgentListCard>

      <AgentConversation
        slug={SLUG}
        agentName={agent?.name ?? 'Manager RH'}
      />
    </>
  );
}
