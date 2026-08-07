'use client';

import { useFormStatus } from 'react-dom';

import { requestCeoSynthesis } from '@/lib/actions/tasks';

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? 'Le CEO travaille…' : 'Demander une synthèse'}
    </button>
  );
}

/**
 * Demande une synthèse au CEO IA.
 *
 * Ce bouton existait déjà dans la maquette mais ne faisait rien. Il déclenche
 * maintenant un vrai tour d'agent : la question apparaît dans la conversation
 * et la réponse arrive par le temps réel.
 */
export function RequestSynthesisButton() {
  return (
    <form action={requestCeoSynthesis}>
      <SubmitButton />
    </form>
  );
}
