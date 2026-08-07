'use client';

import { useFormState, useFormStatus } from 'react-dom';

import { forgetMemory, type ForgetState } from '@/lib/actions/memory';
import { AGENTS } from '@/lib/agents';
import type { AgentMemoryRow, MemoryKind } from '@/types';

const KIND_LABEL: Record<MemoryKind, string> = {
  fact: 'Fait',
  preference: 'Préférence',
  decision: 'Décision',
  summary: 'Résumé',
  contact: 'Contact',
};

const INITIAL_STATE: ForgetState = {};

function ForgetButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="memory-forget" disabled={pending} title="Oublier">
      {pending ? '…' : 'Oublier'}
    </button>
  );
}

function MemoryRow({ memory, canForget }: { memory: AgentMemoryRow; canForget: boolean }) {
  const [state, formAction] = useFormState(forgetMemory, INITIAL_STATE);

  const owner =
    memory.scope === 'agent' && memory.agent_slug && memory.agent_slug in AGENTS
      ? AGENTS[memory.agent_slug as keyof typeof AGENTS].fallbackName
      : 'Toute l’équipe';

  return (
    <div className="list-row">
      <div>
        <div className="list-title">{memory.content}</div>
        <div className="list-meta">
          {KIND_LABEL[memory.kind]} · {owner} · importance {memory.importance}/5
          {memory.expires_at ? ' · temporaire' : ''}
        </div>
        {state.error ? <div className="list-meta" style={{ color: 'var(--red)' }}>{state.error}</div> : null}
      </div>
      {canForget ? (
        <form action={formAction} style={{ marginLeft: 'auto' }}>
          <input type="hidden" name="memory_id" value={memory.id} />
          <ForgetButton />
        </form>
      ) : null}
    </div>
  );
}

interface MemoryCardProps {
  memories: AgentMemoryRow[];
  canForget: boolean;
}

/**
 * Ce que les agents savent de l'entreprise.
 *
 * Affiché en clair et supprimable : un système qui mémorise sans permettre de
 * consulter ni d'effacer n'est pas acceptable, ni pour la confiance de
 * l'utilisateur, ni au regard du RGPD.
 */
export function MemoryCard({ memories, canForget }: MemoryCardProps) {
  if (memories.length === 0) {
    return (
      <div className="empty-hint">
        Vos agents n’ont encore rien mémorisé. Ils retiendront d’eux-mêmes ce qui
        compte au fil de vos échanges.
      </div>
    );
  }

  return (
    <div>
      {memories.map((memory) => (
        <MemoryRow key={memory.id} memory={memory} canForget={canForget} />
      ))}
    </div>
  );
}
