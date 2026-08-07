import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Signature HMAC partagée entre Atlas et n8n.
 *
 * Sortant : Atlas signe le corps qu'il envoie, n8n peut vérifier l'origine.
 * Entrant : n8n signe le corps qu'il renvoie, Atlas vérifie avant d'écrire.
 *
 * Le secret n'est jamais transmis dans le corps d'une requête : chaque partie
 * le détient de son côté.
 */

const PREFIX = 'sha256=';

export function signPayload(rawBody: string, secret: string): string {
  return PREFIX + createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

/**
 * Comparaison à temps constant.
 *
 * Un `===` sur des chaînes s'arrête au premier caractère différent : le temps
 * de réponse renseigne alors sur le nombre de caractères corrects, ce qui
 * permet de reconstruire un secret octet par octet. `timingSafeEqual` compare
 * toujours l'intégralité des octets.
 */
export function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a, 'utf8');
  const bufferB = Buffer.from(b, 'utf8');

  // `timingSafeEqual` exige des longueurs égales. Comparer les longueurs en
  // amont ne fuite rien d'exploitable : la longueur du secret n'est pas secrète.
  if (bufferA.length !== bufferB.length) return false;

  return timingSafeEqual(bufferA, bufferB);
}

export function verifySignature(rawBody: string, signature: string, secret: string): boolean {
  if (!signature.startsWith(PREFIX)) return false;
  return safeEqual(signature, signPayload(rawBody, secret));
}
