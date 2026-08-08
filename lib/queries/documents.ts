import { createClient } from '@/lib/supabase/server';
import { unwrapList } from '@/lib/queries/helpers';
import type { DocumentListItem } from '@/types';

/**
 * Documents de l'organisation.
 *
 * `extracted_text` est volontairement EXCLU : il peut peser des centaines de
 * milliers de caractères et n'a aucun usage à l'affichage. Seul le moteur le
 * lit, au moment de composer le contexte d'un agent.
 */
export async function getDocuments(organisationId: string): Promise<DocumentListItem[]> {
  const supabase = createClient();

  // Referme d'abord les documents abandonnés : si n8n n'a jamais rappelé, le
  // document resterait « en analyse » à vie, sans que l'utilisateur puisse
  // comprendre ni relancer.
  await supabase.rpc('expire_stale_documents', { p_organisation_id: organisationId });

  const result = await supabase
    .from('documents')
    .select(
      'id, organisation_id, name, mime_type, size_bytes, storage_path, status, extraction_error, summary, uploaded_by, created_at, updated_at',
    )
    .eq('organisation_id', organisationId)
    .order('created_at', { ascending: false });

  return unwrapList<DocumentListItem>(result, 'documents');
}
