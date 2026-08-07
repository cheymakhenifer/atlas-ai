'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

import { useSupabase } from '@/hooks/use-supabase';

/** Fenêtre de regroupement : un agent qui écrit 3 lignes ne déclenche qu'un rafraîchissement. */
const DEBOUNCE_MS = 250;

/**
 * Rafraîchit la vue serveur quand les données de l'organisation changent.
 *
 * Choix de conception : on ne reconstruit pas l'état côté client à partir des
 * événements Realtime. On se contente de redemander le rendu au serveur, qui
 * reste la source unique de vérité — même requêtes, même RLS, même formatage.
 * L'interface ne peut donc jamais diverger de la base, et il n'y a aucune
 * logique de rendu à maintenir en double.
 *
 * La RLS s'applique aussi au flux temps réel : un abonné ne reçoit que les
 * lignes de ses propres organisations.
 */
export function useRealtimeRefresh(organisationId: string, tables: readonly string[]): void {
  const supabase = useSupabase();
  const router = useRouter();

  // Les tableaux changent d'identité à chaque rendu : on dépend de leur
  // contenu, sinon l'abonnement serait recréé en boucle.
  const tableKey = tables.join(',');

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!organisationId) return;

    const scheduleRefresh = () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => router.refresh(), DEBOUNCE_MS);
    };

    const channel = supabase.channel(`atlas:org:${organisationId}:${tableKey}`);

    for (const table of tableKey.split(',')) {
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          filter: `organisation_id=eq.${organisationId}`,
        },
        scheduleRefresh,
      );
    }

    channel.subscribe();

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      void supabase.removeChannel(channel);
    };
  }, [supabase, router, organisationId, tableKey]);
}
