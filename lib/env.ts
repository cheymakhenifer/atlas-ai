/**
 * Variables d'environnement publiques, lisibles côté serveur ET navigateur.
 * Une variable manquante échoue au démarrage plutôt qu'au premier appel réseau.
 *
 * Les secrets serveur (clé `service_role`, secret n8n) sont dans
 * `lib/env.server.ts`, protégé par `server-only`.
 */
function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Variable d'environnement manquante : ${name}. Copiez .env.example vers .env.local et renseignez-la.`,
    );
  }
  return value;
}

export const env = {
  supabaseUrl: required('NEXT_PUBLIC_SUPABASE_URL', process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: required('NEXT_PUBLIC_SUPABASE_ANON_KEY', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  /**
   * URL publique. Nettoyée du même préfixe accidentel que les webhooks : une
   * valeur du type `NEXT_PUBLIC_SITE_URL=https://…` produirait une adresse de
   * rappel invalide, et n8n ne pourrait jamais joindre Atlas.
   */
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000')
    .trim()
    .replace(/^["']|["';]+$/g, '')
    .replace(/^[A-Z0-9_]+=\s*/, '')
    .replace(/\/+$/, ''),
} as const;
