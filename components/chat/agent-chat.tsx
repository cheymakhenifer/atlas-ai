'use client';

import { useEffect, useRef } from 'react';
import { useFormState, useFormStatus } from 'react-dom';

import { sendChatMessage, type ChatFormState } from '@/lib/actions/chat';
import type { ChatMessageRow } from '@/types';

interface AgentChatProps {
  agentSlug: string;
  messages: ChatMessageRow[];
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
 * Conversation avec un agent. L'historique vient de `chat_messages`.
 * La réponse de l'agent sera produite par le workflow n8n branché sur
 * `sendChatMessage` — non implémenté à ce stade.
 */
export function AgentChat({ agentSlug, messages }: AgentChatProps) {
  const [state, formAction] = useFormState(sendChatMessage, INITIAL_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    formRef.current?.reset();
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [messages.length]);

  return (
    <div className="chat-box">
      <div className="chat-log" ref={logRef}>
        {messages.length === 0 ? (
          <div className="empty-hint">
            Posez une question à cet agent pour démarrer la conversation.
          </div>
        ) : (
          messages.map((message) => (
            <div key={message.id} className={message.role === 'user' ? 'msg user' : 'msg ai'}>
              {message.content}
            </div>
          ))
        )}
      </div>

      <form action={formAction} ref={formRef} className="chat-input">
        <input type="hidden" name="agent_slug" value={agentSlug} />
        <input
          name="content"
          placeholder="Ex. Quelles sont les priorités aujourd'hui ?"
          autoComplete="off"
        />
        <SendButton />
      </form>

      {state.error ? <div className="muted-note">{state.error}</div> : null}
      {state.success ? <div className="muted-note">{state.success}</div> : null}
      <div className="muted-note">
        Les messages sont enregistrés. La réponse de l&apos;agent arrive via n8n.
      </div>
    </div>
  );
}
