import type { NextRequest } from 'next/server';

import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /**
     * Toutes les routes sauf :
     *  - les fichiers statiques et les images ;
     *  - `auth/callback`, appelé avant que la session n'existe ;
     *  - `api/webhooks/*`, appelé par des systèmes externes (n8n) qui n'ont pas
     *    de session utilisateur. Sans cette exclusion, le middleware répondrait
     *    une redirection 307 vers /login et aucun agent ne pourrait jamais
     *    écrire dans Atlas. Ces routes portent leur propre authentification par
     *    jeton partagé et signature HMAC.
     *  - `api/health`, interrogé par la supervision externe. Une sonde qui
     *    reçoit une redirection vers /login ne peut pas distinguer une
     *    application saine d'une application en panne : elle doit répondre
     *    sans session. Elle n'expose aucune donnée, uniquement des booléens.
     */
    '/((?!_next/static|_next/image|favicon.ico|auth/callback|api/webhooks|api/health|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
