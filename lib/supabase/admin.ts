import 'server-only';

import { createClient as createSupabaseClient } from '@supabase/supabase-js';

import { env } from '@/lib/env';
import { serverEnv } from '@/lib/env.server';
import type { Database } from '@/types/database';

/**
 * Client Supabase à privilèges élevés (`service_role`).
 *
 * ⚠️ Ce client CONTOURNE ENTIÈREMENT LA RLS. Il ne porte aucune session
 * utilisateur : tout cloisonnement doit être écrit explicitement dans la
 * requête (`.eq('organisation_id', …)`) ou garanti par la fonction SQL appelée.
 *
 * Usages légitimes, et uniquement ceux-ci :
 *   - créer et clôturer les `agent_runs` (un utilisateur ne doit pas pouvoir
 *     forger une exécution ni s'attribuer un résultat) ;
 *   - traiter le webhook entrant de n8n, qui n'a pas de session utilisateur.
 *
 * Pour toute requête déclenchée par un utilisateur, utiliser
 * `lib/supabase/server.ts` : la RLS reste alors la dernière ligne de défense.
 */
export function createAdminClient() {
  return createSupabaseClient<Database>(env.supabaseUrl, serverEnv.supabaseServiceRoleKey, {
    auth: {
      // Aucune session à persister ni à rafraîchir : ce client est sans état.
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
