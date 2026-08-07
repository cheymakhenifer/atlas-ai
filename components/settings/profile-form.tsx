'use client';

import { useFormState, useFormStatus } from 'react-dom';

import { updateProfile, type ProfileFormState } from '@/lib/actions/profile';
import type { ProfileRow } from '@/types';

interface ProfileFormProps {
  profile: ProfileRow | null;
  email: string | null;
}

const INITIAL_STATE: ProfileFormState = {};

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? 'Enregistrement…' : 'Enregistrer'}
    </button>
  );
}

/** Édition du profil de l'utilisateur connecté. */
export function ProfileForm({ profile, email }: ProfileFormProps) {
  const [state, formAction] = useFormState(updateProfile, INITIAL_STATE);

  return (
    <form action={formAction}>
      <label className="auth-field">
        <span>E-mail</span>
        <input value={email ?? ''} readOnly disabled />
      </label>

      <label className="auth-field">
        <span>Nom complet</span>
        <input name="full_name" defaultValue={profile?.full_name ?? ''} autoComplete="name" />
      </label>

      <label className="auth-field">
        <span>Fonction</span>
        <input name="job_title" defaultValue={profile?.job_title ?? ''} />
      </label>

      {state.error ? <div className="auth-error">{state.error}</div> : null}
      {state.notice ? <div className="auth-notice">{state.notice}</div> : null}

      <div className="hero-actions" style={{ marginTop: 16 }}>
        <SaveButton />
      </div>
    </form>
  );
}
