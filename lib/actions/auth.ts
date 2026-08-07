'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { env } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

export interface AuthFormState {
  error?: string;
  notice?: string;
}

function readCredentials(formData: FormData) {
  return {
    email: String(formData.get('email') ?? '').trim(),
    password: String(formData.get('password') ?? ''),
    redirectTo: String(formData.get('redirectTo') ?? '/dashboard'),
  };
}

/** Connexion par e-mail et mot de passe. */
export async function signIn(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const { email, password, redirectTo } = readCredentials(formData);

  if (!email || !password) {
    return { error: 'Renseignez votre e-mail et votre mot de passe.' };
  }

  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: 'E-mail ou mot de passe incorrect.' };
  }

  revalidatePath('/', 'layout');
  redirect(redirectTo.startsWith('/') ? redirectTo : '/dashboard');
}

/** Création de compte. L'organisation est rattachée ensuite par un invitant. */
export async function signUp(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const { email, password } = readCredentials(formData);

  if (!email || password.length < 8) {
    return { error: 'Mot de passe de 8 caractères minimum.' };
  }

  const supabase = createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${env.siteUrl}/auth/callback` },
  });

  if (error) {
    return { error: "Création de compte impossible. Vérifiez l'adresse e-mail." };
  }

  return { notice: 'Compte créé. Confirmez votre adresse e-mail pour vous connecter.' };
}

/** Déconnexion. */
export async function signOut(): Promise<void> {
  const supabase = createClient();
  await supabase.auth.signOut();
  revalidatePath('/', 'layout');
  redirect('/login');
}
