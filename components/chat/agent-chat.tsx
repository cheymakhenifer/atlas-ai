'use client';

import { useEffect, useRef } from 'react';
import { useFormState, useFormStatus } from 'react-dom';

import { sendChatMessage, type ChatFormState } from '@/lib/actions/chat';
import type { AgentRunRow, ChatMessageRow } from '@/types';

interface AgentChatProps {
  agentSlug: string;
  agentName: string;
  messages: ChatMessageRow[];
  /** Dernière exécution : porte l'attente en cours ou l'erreur du tour précédent. */
  latestRun: AgentRunRow | null;
  /** Faux tant qu'aucun workflow n8n n'est branché : on le dit clairement. */
  engineReady: boolean;
}

const INITIAL_STATE: ChatFormState = {};

function SendButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? 'Envoi…' : 'Envoyer'}
    </button>
  );
}

/**
 * Conversation avec un agent.
 *
 * L'envoi ne bloque plus sur la réflexion de l'agent : le moteur trace
 * l'exécution et rend la main. Tant que le tour est ouvert, une bulle d'attente
 * s'affiche ; la réponse arrive par le temps réel (souscription portée par
 * <RealtimeBridge/> dans la coquille), qu'elle vienne de la réponse immédiate
 * de n8n ou de son rappel différé.
 */
export function AgentChat({
  agentSlug,
  agentName,
  messages,
  latestRun,
  engineReady,
}: AgentChatProps) {
  const [state, formAction] = useFormState(sendChatMessage, INITIAL_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const isThinking = latestRun?.status === 'queued' || latestRun?.status === 'running';

  // Une exécution en échec n'est signalée que si aucune réponse n'a suivi :
  // sinon on afficherait une erreur périmée sous une conversation qui avance.
  const lastMessage = messages[messages.length - 1];
  const runFailed =
    latestRun?.status === 'failed' &&
    (!lastMessage ||
      lastMessage.role === 'user' ||
      new Date(latestRun.created_at) > new Date(lastMessage.created_at));

  useEffect(() => {
    formRef.current?.reset();
  }, [messages.length]);

  // Toujours montrer le bas de la conversation, y compris pendant l'attente.
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [messages.length, isThinking]);

  return (
    <div className="chat-box">
      <div className="chat-log" ref={logRef}>
        {messages.length === 0 && !isThinking ? (
          <div className="empty-hint">
            Posez une question à {agentName} pour démarrer la conversation.
          </div>
        ) : (
          messages.map((message) => (
            <div key={message.id} className={message.role === 'user' ? 'msg user' : 'msg ai'}>
              {message.content}
            </div>
          ))
        )}

        {isThinking ? (
          <div className="msg ai msg-thinking" aria-live="polite">
            <span className="thinking-dot" />
            <span className="thinking-dot" />
            <span className="thinking-dot" />
            <span className="thinking-label">{agentName} réfléchit…</span>
          </div>
        ) : null}
      </div>

      <form action={formAction} ref={formRef} className="chat-input">
        <input type="hidden" name="agent_slug" value={agentSlug} />
        <input
          name="content"
          placeholder={`Écrivez à ${agentName}…`}
          autoComplete="off"
          maxLength={4000}
          disabled={isThinking || !engineReady}
        />
        <SendButton />
      </form>

      {!engineReady ? (
        <div className="muted-note">
          Le moteur d&apos;agents n&apos;est pas encore branché. Renseignez
          {' '}<code>SUPABASE_SERVICE_ROLE_KEY</code>, <code>N8N_WEBHOOK_SECRET</code> et
          {' '}<code>N8N_AGENT_WEBHOOK_URL</code> dans <code>.env.local</code>.
        </div>
      ) : null}

      {state.error ? <div className="auth-error">{state.error}</div> : null}

      {!state.error && runFailed && latestRun?.error ? (
        <div className="auth-error">{latestRun.error}</div>
      ) : null}
    </div>
  );
}
