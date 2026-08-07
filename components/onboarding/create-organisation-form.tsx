'use client';

import { useFormState, useFormStatus } from 'react-dom';

import { createOrganisation, type CreateOrganisationState } from '@/lib/actions/organisation';

const INITIAL_STATE: CreateOrganisationState = {};

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      className="btn btn-primary"
      disabled={pending}
      style={{ width: '100%', marginTop: 18 }}
    >
      {pending ? 'Installation de votre équipe…' : 'Créer mon entreprise'}
    </button>
  );
}

/**
 * Premier écran d'un nouveau dirigeant : nommer son entreprise.
 * L'équipe des huit agents est installée automatiquement côté base.
 */
export function CreateOrganisationForm() {
  const [state, formAction] = useFormState(createOrganisation, INITIAL_STATE);

  return (
    <form action={formAction}>
      <label className="auth-field">
        <span>Nom de votre entreprise</span>
        <input
          name="name"
          type="text"
          required
          maxLength={120}
          autoFocus
          autoComplete="organization"
          placeholder="Ex. Atelier Nova"
        />
      </label>

      {state.error ? <div className="auth-error">{state.error}</div> : null}

      <SubmitButton />
    </form>
  );
}
