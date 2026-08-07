import { AgentChat } from '@/components/chat/agent-chat';
import { Card } from '@/components/ui/card';
import { SectionHead } from '@/components/ui/section-head';
import { isEngineConfigured } from '@/lib/env.server';
import { getChatMessages, getLatestAgentRun } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

interface AgentConversationProps {
  slug: string;
  agentName: string;
  /** Le CEO étant la porte d'entrée, sa conversation se présente autrement. */
  title?: string;
}

/**
 * Bloc de conversation d'une page agent.
 *
 * Composant serveur : il charge l'historique et l'état d'exécution, puis passe
 * le tout au composant client. Mutualisé pour que les huit pages agent
 * partagent exactement le même comportement.
 *
 * `requireSessionContext()` est mémoïsé par requête : l'appeler ici en plus de
 * la page ne coûte aucune requête supplémentaire.
 */
export async function AgentConversation({ slug, agentName, title }: AgentConversationProps) {
  const { organisation, userId } = await requireSessionContext();

  const [messages, latestRun] = await Promise.all([
    getChatMessages(organisation.id, userId, slug),
    getLatestAgentRun(organisation.id, userId, slug),
  ]);

  return (
    <Card style={{ marginTop: 14 }}>
      <SectionHead title={title ?? `Parler à ${agentName}`} />
      <AgentChat
        agentSlug={slug}
        agentName={agentName}
        messages={messages}
        latestRun={latestRun}
        engineReady={isEngineConfigured()}
      />
    </Card>
  );
}
