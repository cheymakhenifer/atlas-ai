'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';

import { requestDocumentExtraction } from '@/lib/agents/documents';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { requireSessionContext } from '@/lib/session';

export interface DocumentUploadState {
  error?: string;
  notice?: string;
}

/** Doit rester aligné sur `allowed_mime_types` du bucket (migration 0009). */
const ACCEPTED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/plain',
  'text/csv',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const MAX_SIZE_BYTES = 20 * 1024 * 1024;

/** Nombre de documents conservés par organisation. */
const MAX_DOCUMENTS = 200;

/**
 * Assainit un nom de fichier pour le chemin de stockage.
 *
 * Le nom d'origine est conservé en base pour l'affichage ; seul le chemin est
 * normalisé. Sans cela, un nom contenant `../` ou des caractères de contrôle
 * pourrait sortir du préfixe d'organisation sur lequel repose tout le
 * cloisonnement du stockage.
 */
function safeFileName(name: string): string {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[^\w.\- ]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+/, '')
    .slice(-80);

  return cleaned || 'document';
}

/**
 * Téléverse un document et déclenche son analyse.
 *
 * Le fichier est écrit avec la session de l'utilisateur : ce sont les policies
 * de `storage.objects` (migration 0009) qui vérifient que le préfixe du chemin
 * correspond bien à une de ses organisations. L'organisation vient du contexte
 * de session, jamais du formulaire.
 */
export async function uploadDocument(
  _previousState: DocumentUploadState,
  formData: FormData,
): Promise<DocumentUploadState> {
  const file = formData.get('file');

  if (!(file instanceof File) || file.size === 0) {
    return { error: 'Choisissez un fichier.' };
  }

  if (file.size > MAX_SIZE_BYTES) {
    return { error: 'Fichier trop volumineux (20 Mo maximum).' };
  }

  if (!ACCEPTED_MIME_TYPES.has(file.type)) {
    return {
      error: 'Format non pris en charge. PDF, Word, Excel, CSV, texte ou image.',
    };
  }

  const { organisation, userId, role } = await requireSessionContext();

  if (role !== 'owner' && role !== 'admin') {
    return { error: "Seul un administrateur de l'organisation peut ajouter un document." };
  }

  const supabase = createClient();

  const { count } = await supabase
    .from('documents')
    .select('id', { count: 'exact', head: true })
    .eq('organisation_id', organisation.id);

  if ((count ?? 0) >= MAX_DOCUMENTS) {
    return { error: `Limite de ${MAX_DOCUMENTS} documents atteinte. Supprimez-en avant d'en ajouter.` };
  }

  // Le préfixe d'organisation est ce sur quoi repose le cloisonnement du
  // stockage : il ne vient jamais d'une saisie utilisateur.
  const storagePath = `${organisation.id}/${randomUUID()}-${safeFileName(file.name)}`;

  const { error: uploadError } = await supabase.storage
    .from('documents')
    .upload(storagePath, file, { contentType: file.type, upsert: false });

  if (uploadError) {
    console.error('[uploadDocument] stockage', { message: uploadError.message });
    return { error: "Le fichier n'a pas pu être enregistré." };
  }

  const { data: document, error: insertError } = await supabase
    .from('documents')
    .insert({
      organisation_id: organisation.id,
      name: file.name.slice(0, 200),
      mime_type: file.type,
      size_bytes: file.size,
      storage_path: storagePath,
      uploaded_by: userId,
    })
    .select('*')
    .single();

  if (insertError || !document) {
    // Le fichier est déjà en place : sans cette reprise, il resterait orphelin
    // dans le bucket, invisible et facturé.
    await createAdminClient().storage.from('documents').remove([storagePath]);
    console.error('[uploadDocument] insertion', { message: insertError?.message });
    return { error: "Le document n'a pas pu être enregistré." };
  }

  const dispatch = await requestDocumentExtraction(document);

  revalidatePath('/documents');

  if (!dispatch.dispatched) {
    return {
      error: `Document enregistré, mais son analyse n'a pas pu démarrer : ${dispatch.error}`,
    };
  }

  return { notice: `« ${document.name} » est en cours d'analyse.` };
}

export interface DocumentDeleteState {
  error?: string;
}

/** Supprime un document et son fichier. */
export async function deleteDocument(
  _previousState: DocumentDeleteState,
  formData: FormData,
): Promise<DocumentDeleteState> {
  const documentId = String(formData.get('document_id') ?? '').trim();
  if (!documentId) return { error: 'Document introuvable.' };

  await requireSessionContext();
  const supabase = createClient();

  // Lecture d'abord : la RLS garantit qu'on ne voit que ses propres documents.
  const { data: document } = await supabase
    .from('documents')
    .select('id, storage_path')
    .eq('id', documentId)
    .maybeSingle();

  if (!document) return { error: 'Document introuvable.' };

  const { error } = await supabase.from('documents').delete().eq('id', documentId);

  if (error) {
    console.error('[deleteDocument] échec', { code: error.code, message: error.message });
    return { error: 'Ce document n’a pas pu être supprimé.' };
  }

  // La ligne est partie : on retire aussi le fichier. Un échec ici laisse un
  // orphelin dans le bucket, sans conséquence pour l'utilisateur — on le trace.
  const { error: storageError } = await supabase.storage
    .from('documents')
    .remove([document.storage_path]);

  if (storageError) {
    console.error('[deleteDocument] fichier orphelin', {
      path: document.storage_path,
      message: storageError.message,
    });
  }

  revalidatePath('/documents');
  return {};
}
