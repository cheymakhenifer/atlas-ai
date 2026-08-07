'use client';

import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';

import { useSupabase } from '@/hooks/use-supabase';

interface CurrentUserState {
  user: User | null;
  isLoading: boolean;
}

/**
 * Utilisateur connecté côté client, synchronisé avec les changements de session
 * (déconnexion depuis un autre onglet, expiration du token).
 *
 * Pour du rendu serveur, préférer `getSessionContext()` : pas de flash de
 * chargement et les données arrivent déjà filtrées par la RLS.
 */
export function useCurrentUser(): CurrentUserState {
  const supabase = useSupabase();
  const [state, setState] = useState<CurrentUserState>({ user: null, isLoading: true });

  useEffect(() => {
    let active = true;

    supabase.auth.getUser().then(({ data }) => {
      if (active) setState({ user: data.user, isLoading: false });
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setState({ user: session?.user ?? null, isLoading: false });
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  return state;
}
