'use client';

import { useOrganisation } from '@/hooks/use-organisation';
import { useRealtimeRefresh } from '@/hooks/use-realtime-refresh';

/**
 * Tables dont un changement doit rafraîchir l'écran courant.
 *
 * - `activities` et `agents` : tableau de bord (journal, statuts).
 * - `chat_messages` et `agent_runs` : conversations et état d'attente.
 */
const WATCHED_TABLES = ['activities', 'agents', 'chat_messages', 'agent_runs'] as const;

/**
 * Branche l'application sur le temps réel Supabase.
 *
 * Monté une seule fois dans la coquille authentifiée : une souscription par
 * session, pas une par page. C'est ce qui fait que le tableau de bord et les
 * conversations se mettent à jour quand un agent travaille, sans rechargement
 * ni sondage périodique.
 *
 * Ne rend rien.
 */
export function RealtimeBridge() {
  const { organisation } = useOrganisation();
  useRealtimeRefresh(organisation.id, WATCHED_TABLES);
  return null;
}
