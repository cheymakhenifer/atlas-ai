import type { PostgrestError } from '@supabase/supabase-js';

interface QueryResult<T> {
  data: T | null;
  error: PostgrestError | null;
}

/**
 * Déballe une réponse Supabase en remontant une erreur lisible.
 * Les erreurs de requête sont des bugs : on les laisse remonter à l'error
 * boundary plutôt que de renvoyer silencieusement une liste vide.
 */
export function unwrapList<T>(result: QueryResult<T[]>, resource: string): T[] {
  if (result.error) {
    throw new Error(`Chargement impossible (${resource}) : ${result.error.message}`);
  }
  return result.data ?? [];
}

export function unwrapMaybe<T>(result: QueryResult<T>, resource: string): T | null {
  if (result.error) {
    throw new Error(`Chargement impossible (${resource}) : ${result.error.message}`);
  }
  return result.data;
}
