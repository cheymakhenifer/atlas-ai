'use client';

import { useEffect, useRef } from 'react';
import { useFormState, useFormStatus } from 'react-dom';

import { requestAgentTask, type TaskRequestState } from '@/lib/actions/tasks';

const INITIAL_STATE: TaskRequestState = {};

interface TaskRequestFormProps {
  agentSlug: string;
  agentName: string;
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? 'Envoi…' : 'Confier'}
    </button>
  );
}

/**
 * Confier une tâche à un agent.
 *
 * Remplace les boutons « + Nouveau contrat / lead / campagne » qui n'ouvraient
 * rien. Le dirigeant ne saisit pas de fiche : il décrit ce qu'il veut, et
 * l'agent s'en charge. La tâche est créée puis l'agent est déclenché dans la
 * foulée.
 */
export function TaskRequestForm({ agentSlug, agentName }: TaskRequestFormProps) {
  const [state, formAction] = useFormState(requestAgentTask, INITIAL_STATE);
  const formRef = useRef<HTMLFormElement>(null);

  // Vider le champ après un envoi réussi, pas après une erreur : sinon
  // l'utilisateur perdrait ce qu'il vient d'écrire.
  useEffect(() => {
    if (state.notice) formRef.current?.reset();
  }, [state.notice]);

  return (
    <form action={formAction} ref={formRef} className="task-request">
      <input type="hidden" name="agent_slug" value={agentSlug} />
      <input
        name="title"
        placeholder={`Que voulez-vous confier à ${agentName} ?`}
        autoComplete="off"
        maxLength={200}
        required
      />
      <label className="task-request-check" title="L'agent préparera sans rien déclencher">
        <input type="checkbox" name="requires_validation" defaultChecked />
        <span>Valider avant action</span>
      </label>
      <SubmitButton />

      {state.error ? <div className="auth-error task-request-message">{state.error}</div> : null}
      {state.notice ? <div className="auth-notice task-request-message">{state.notice}</div> : null}
    </form>
  );
}
