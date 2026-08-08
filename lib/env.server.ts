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

/**
 * Lit une URL d'environnement en la nettoyant.
 *
 * Corrige deux erreurs de saisie qui rendent l'application inutilisable sans
 * qu'aucun message ne l'explique :
 *
 *  1. **La ligne entière collée dans la valeur** — `NOM=https://…` au lieu de
 *     `https://…`. Observé en production sur Vercel : `fetch()` échoue sur une
 *     URL invalide, aucun agent ne répond, et rien dans les journaux ne dit
 *     pourquoi. Le préfixe est retiré.
 *  2. Espaces, guillemets ou point-virgule final.
 *
 * Une valeur qui reste invalide après nettoyage renvoie `null` : mieux vaut un
 * message clair « aucun workflow configuré » qu'un appel réseau voué à échouer.
 */
function readUrl(name: string, raw: string | undefined): string | undefined {
  if (!raw) return undefined;

  let value = raw.trim().replace(/^["']|["';]+$/g, '').trim();

  // « NOM=https://… » -> « https://… », quel que soit le nom de variable.
  const prefixed = /^[A-Z0-9_]+=\s*(.+)$/.exec(value);
  if (prefixed?.[1]) {
    console.warn(
      `[env] ${name} contenait son propre nom : "${value.slice(0, 40)}…". ` +
        `Préfixe retiré. Corrigez la variable chez votre hébergeur.`,
    );
    value = prefixed[1].trim();
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocole');
    return parsed.toString();
  } catch {
    console.error(`[env] ${name} n'est pas une URL exploitable : "${value.slice(0, 60)}".`);
    return undefined;
  }
}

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
  n8nAgentWebhookUrl: readUrl('N8N_AGENT_WEBHOOK_URL', process.env.N8N_AGENT_WEBHOOK_URL),

  /**
   * Workflow n8n chargé d'extraire le texte des documents.
   * À défaut, le webhook générique des agents est utilisé : le corps porte
   * `event: "document.uploaded"`, le workflow n'a qu'à aiguiller.
   */
  n8nDocumentWebhookUrl: readUrl('N8N_DOCUMENT_WEBHOOK_URL', process.env.N8N_DOCUMENT_WEBHOOK_URL),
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
  const key = `N8N_WEBHOOK_URL_${agentSlug.toUpperCase()}`;
  const perAgent = readUrl(key, process.env[key]);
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
