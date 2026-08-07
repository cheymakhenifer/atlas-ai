'use client';

import { createBrowserClient } from '@supabase/ssr';

import { env } from '@/lib/env';
import type { Database } from '@/types/database';

/**
 * Client Supabase côté navigateur (composants `'use client'`).
 * `createBrowserClient` mémoïse l'instance : l'appeler à chaque rendu est sûr.
 */
export function createClient() {
  return createBrowserClient<Database>(env.supabaseUrl, env.supabaseAnonKey);
}
