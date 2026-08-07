'use client';

import { useFormState, useFormStatus } from 'react-dom';

import { signIn, signUp, type AuthFormState } from '@/lib/actions/auth';

interface LoginFormProps {
  /** Route d'origine, restaurée après connexion. */
  redirectTo: string;
}

const INITIAL_STATE: AuthFormState = {};

function SubmitButtons({ signUpAction }: { signUpAction: (formData: FormData) => void }) {
  const { pending } = useFormStatus();

  return (
    <>
      <button type="submit" className="btn btn-primary" disabled={pending} style={{ width: '100%' }}>
        {pending ? 'Un instant…' : 'Se connecter'}
      </button>
      <button
        type="submit"
        formAction={signUpAction}
        className="btn"
        disabled={pending}
        style={{ width: '100%', marginTop: 10 }}
      >
        Créer un compte
      </button>
    </>
  );
}

/**
 * Connexion par e-mail / mot de passe.
 * Les deux boutons partagent les mêmes champs : la création de compte réutilise
 * l'e-mail et le mot de passe saisis.
 */
export function LoginForm({ redirectTo }: LoginFormProps) {
  const [signInState, signInAction] = useFormState(signIn, INITIAL_STATE);
  const [signUpState, signUpAction] = useFormState(signUp, INITIAL_STATE);

  const message: AuthFormState = signUpState.error ?? signUpState.notice ? signUpState : signInState;

  return (
    <form action={signInAction}>
      <input type="hidden" name="redirectTo" value={redirectTo} />

      <label className="auth-field">
        <span>E-mail</span>
        <input name="email" type="email" autoComplete="email" required />
      </label>

      <label className="auth-field">
        <span>Mot de passe</span>
        <input name="password" type="password" autoComplete="current-password" required />
      </label>

      {message.error ? <div className="auth-error">{message.error}</div> : null}
      {message.notice ? <div className="auth-notice">{message.notice}</div> : null}

      <div style={{ marginTop: 18 }}>
        <SubmitButtons signUpAction={signUpAction} />
      </div>
    </form>
  );
}
