import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';

import { env } from '@/lib/env';
import type { Database } from '@/types/database';

/**
 * Client Supabase côté serveur (Server Components, Route Handlers, Server Actions).
 * La session est portée par les cookies : l'utilisateur reste identifié et les
 * policies RLS s'appliquent automatiquement à chaque requête.
 */
export function createClient() {
  const cookieStore = cookies();

  return createServerClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options?: Record<string, unknown> }>) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Appelé depuis un Server Component : le rafraîchissement de session
          // est déjà pris en charge par le middleware, on peut ignorer.
        }
      },
    },
  });
}
