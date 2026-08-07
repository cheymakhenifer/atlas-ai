'use client';

import { useEffect, useRef } from 'react';
import { useFormState, useFormStatus } from 'react-dom';

import { uploadDocument, type DocumentUploadState } from '@/lib/actions/documents';

const INITIAL_STATE: DocumentUploadState = {};

function UploadButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? 'Envoi…' : 'Ajouter'}
    </button>
  );
}

/**
 * Téléversement d'un document.
 *
 * Le champ est vidé uniquement en cas de succès : une erreur ne doit pas
 * obliger l'utilisateur à resélectionner son fichier.
 */
export function DocumentUpload() {
  const [state, formAction] = useFormState(uploadDocument, INITIAL_STATE);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.notice) formRef.current?.reset();
  }, [state.notice]);

  return (
    <form action={formAction} ref={formRef} className="document-upload">
      <input
        type="file"
        name="file"
        required
        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.md,.png,.jpg,.jpeg,.webp"
      />
      <UploadButton />

      {state.error ? <div className="auth-error document-upload-message">{state.error}</div> : null}
      {state.notice ? (
        <div className="auth-notice document-upload-message">{state.notice}</div>
      ) : null}
    </form>
  );
}
