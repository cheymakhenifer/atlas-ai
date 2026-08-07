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
     */
    '/((?!_next/static|_next/image|favicon.ico|auth/callback|api/webhooks|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
