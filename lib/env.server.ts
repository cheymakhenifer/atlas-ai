import 'server-only';

/**
 * Variables d'environnement réservées au serveur.
 *
 * `import 'server-only'` fait échouer la compilation si ce module est importé,
 * même indirectement, depuis un composant client. C'est la garantie que la clé
 * `service_role` — qui contourne toute la RLS — ne peut pas se retrouver dans
 * un bundle navigateur.
 *
 * Les variables publiques restent dans `lib/env.ts`, importable des deux côtés.
 */

function requiredServer(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Variable d'environnement serveur manquante : ${name}. Renseignez-la dans .env.local.`,
    );
  }
  return value;
}

export const serverEnv = {
  /**
   * Clé `service_role` Supabase. Contourne la RLS : ne doit servir qu'aux
   * écritures du moteur (création de runs, webhook entrant), jamais à une
   * requête déclenchée par un utilisateur sans vérification préalable.
   * Supabase → Project Settings → API → `service_role`.
   */
  get supabaseServiceRoleKey(): string {
    return requiredServer('SUPABASE_SERVICE_ROLE_KEY', process.env.SUPABASE_SERVICE_ROLE_KEY);
  },

  /**
   * Secret partagé avec n8n. Authentifie les appels entrants sur
   * `/api/webhooks/n8n` et signe les appels sortants vers n8n.
   */
  get n8nWebhookSecret(): string {
    return requiredServer('N8N_WEBHOOK_SECRET', process.env.N8N_WEBHOOK_SECRET);
  },

  /**
   * Webhook n8n unique recevant tous les agents (`agent_slug` est dans le
   * corps). Un webhook par agent reste possible via `N8N_WEBHOOK_URL_<SLUG>`.
   */
  n8nAgentWebhookUrl: process.env.N8N_AGENT_WEBHOOK_URL,

  /**
   * Workflow n8n chargé d'extraire le texte des documents.
   * À défaut, le webhook générique des agents est utilisé : le corps porte
   * `event: "document.uploaded"`, le workflow n'a qu'à aiguiller.
   */
  n8nDocumentWebhookUrl: process.env.N8N_DOCUMENT_WEBHOOK_URL,
} as const;

/** Webhook chargé de l'analyse documentaire. */
export function resolveDocumentWebhookUrl(): string | null {
  return serverEnv.n8nDocumentWebhookUrl ?? serverEnv.n8nAgentWebhookUrl ?? null;
}

/**
 * Webhook à utiliser pour un agent donné.
 *
 * Ordre de résolution : surcharge par agent (`N8N_WEBHOOK_URL_<SLUG>`), puis
 * webhook générique. `null` si rien n'est configuré.
 *
 * `N8N_CEO_WEBHOOK_URL` n'est PLUS consulté. Cette compatibilité héritée
 * primait sur le webhook générique et a envoyé le CEO vers l'ancien workflow
 * alors que la configuration semblait correcte — un piège silencieux, qui reste
 * armé tant que la variable traîne dans un environnement. La surcharge par
 * agent (`N8N_WEBHOOK_URL_CEO`) couvre le même besoin, explicitement.
 */
export function resolveAgentWebhookUrl(agentSlug: string): string | null {
  const perAgent = process.env[`N8N_WEBHOOK_URL_${agentSlug.toUpperCase()}`];
  if (perAgent) return perAgent;

  return serverEnv.n8nAgentWebhookUrl ?? null;
}

/** Le moteur est-il configuré ? Utilisé pour afficher un message clair. */
export function isEngineConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_SERVICE_ROLE_KEY &&
      process.env.N8N_WEBHOOK_SECRET &&
      process.env.N8N_AGENT_WEBHOOK_URL,
  );
}
