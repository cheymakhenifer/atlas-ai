'use client';

import { useFormState, useFormStatus } from 'react-dom';

import { decideTask, type TaskDecisionState } from '@/lib/actions/tasks';

const INITIAL_STATE: TaskDecisionState = {};

interface TaskDecisionProps {
  taskId: string;
}

function DecisionButtons() {
  const { pending } = useFormStatus();

  return (
    <div className="task-actions">
      <button
        type="submit"
        name="decision"
        value="reject"
        className="btn"
        disabled={pending}
      >
        Refuser
      </button>
      <button
        type="submit"
        name="decision"
        value="approve"
        className="btn btn-primary"
        disabled={pending}
      >
        {pending ? 'Enregistrement…' : 'Valider'}
      </button>
    </div>
  );
}

/**
 * Décision du dirigeant sur une tâche.
 *
 * Deux boutons dans un même formulaire : c'est l'attribut `value` du bouton
 * pressé qui porte la décision. Un seul aller-retour, aucun état intermédiaire
 * à gérer côté client.
 */
export function TaskDecision({ taskId }: TaskDecisionProps) {
  const [state, formAction] = useFormState(decideTask, INITIAL_STATE);

  return (
    <form action={formAction}>
      <input type="hidden" name="task_id" value={taskId} />
      <DecisionButtons />
      {state.error ? <div className="auth-error">{state.error}</div> : null}
    </form>
  );
}
