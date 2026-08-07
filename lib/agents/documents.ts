import 'server-only';

import { env } from '@/lib/env';
import { resolveDocumentWebhookUrl, serverEnv } from '@/lib/env.server';
import { signPayload } from '@/lib/agents/signature';
import { createAdminClient } from '@/lib/supabase/admin';
import type { DocumentRow } from '@/types';

/**
 * Extraction du texte d'un document, déléguée à n8n.
 *
 * Atlas ne lit pas les PDF : il stocke, il donne un accès temporaire, et il
 * récupère le texte. Séparer les deux permet de changer d'outil d'extraction
 * (n8n, un service dédié, un modèle multimodal) sans toucher à l'application.
 *
 * SÉCURITÉ : n8n reçoit une URL SIGNÉE valable une heure, jamais un accès
 * permanent au stockage ni la clé `service_role`. Passé ce délai, le lien ne
 * vaut plus rien.
 */

/** Durée de validité du lien transmis à n8n. */
const SIGNED_URL_TTL_SECONDS = 3600;

/** Au-delà, on considère que n8n n'a pas pris l'appel. */
const DISPATCH_TIMEOUT_MS = 15_000;

export interface ExtractionDispatchResult {
  dispatched: boolean;
  error?: string;
}

export async function requestDocumentExtraction(
  document: DocumentRow,
): Promise<ExtractionDispatchResult> {
  const webhookUrl = resolveDocumentWebhookUrl();
  if (!webhookUrl) {
    return {
      dispatched: false,
      error: "Aucun workflow n8n n'est configuré pour l'analyse de documents.",
    };
  }

  const admin = createAdminClient();

  const { data: signed, error: signError } = await admin.storage
    .from('documents')
    .createSignedUrl(document.storage_path, SIGNED_URL_TTL_SECONDS);

  if (signError || !signed?.signedUrl) {
    return { dispatched: false, error: "Le lien de téléchargement n'a pas pu être créé." };
  }

  await admin.from('documents').update({ status: 'processing' }).eq('id', document.id);

  const payload = {
    event: 'document.uploaded',
    document: {
      id: document.id,
      name: document.name,
      mime_type: document.mime_type,
      size_bytes: document.size_bytes,
      // Valable une heure. n8n doit télécharger immédiatement.
      download_url: signed.signedUrl,
    },
    organisation: { id: document.organisation_id },
    callback_url: `${env.siteUrl.replace(/\/$/, '')}/api/webhooks/n8n`,
    sent_at: new Date().toISOString(),
  };

  const rawBody = JSON.stringify(payload);

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Atlas-Signature': signPayload(rawBody, serverEnv.n8nWebhookSecret),
      },
      body: rawBody,
      signal: AbortSignal.timeout(DISPATCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      const reason = `Le workflow n8n a répondu ${response.status}.`;
      await admin.rpc('complete_document_extraction', {
        p_document_id: document.id,
        p_error: reason,
      });
      return { dispatched: false, error: reason };
    }
  } catch (error) {
    const reason =
      error instanceof Error && error.name === 'TimeoutError'
        ? "Le workflow n8n n'a pas répondu dans le délai imparti."
        : "Le workflow n8n est injoignable.";

    await admin.rpc('complete_document_extraction', {
      p_document_id: document.id,
      p_error: reason,
    });
    return { dispatched: false, error: reason };
  }

  return { dispatched: true };
}
