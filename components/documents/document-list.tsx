'use client';

import { useFormState, useFormStatus } from 'react-dom';

import { deleteDocument, type DocumentDeleteState } from '@/lib/actions/documents';
import { EmptyState } from '@/components/ui/empty-state';
import { Tag } from '@/components/ui/tag';
import { formatRelativeTime } from '@/lib/format';
import type { DocumentListItem, DocumentStatus, TagTone } from '@/types';

const STATUS_LABEL: Record<DocumentStatus, string> = {
  uploaded: 'En attente',
  processing: 'Analyse en cours',
  ready: 'Exploitable',
  failed: 'Échec',
};

const STATUS_TONE: Record<DocumentStatus, TagTone> = {
  uploaded: 'neutral',
  processing: 'blue',
  ready: 'green',
  failed: 'red',
};

const INITIAL_STATE: DocumentDeleteState = {};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function DeleteButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="memory-forget" disabled={pending}>
      {pending ? '…' : 'Supprimer'}
    </button>
  );
}

function DocumentRowItem({ document, canDelete }: { document: DocumentListItem; canDelete: boolean }) {
  const [state, formAction] = useFormState(deleteDocument, INITIAL_STATE);

  return (
    <div className="list-row">
      <div>
        <div className="list-title">{document.name}</div>
        <div className="list-meta">
          {formatSize(document.size_bytes)} · ajouté {formatRelativeTime(document.created_at).toLowerCase()}
          {document.summary ? ` · ${document.summary}` : ''}
        </div>
        {document.status === 'failed' && document.extraction_error ? (
          <div className="list-meta" style={{ color: 'var(--red)' }}>
            {document.extraction_error}
          </div>
        ) : null}
        {state.error ? (
          <div className="list-meta" style={{ color: 'var(--red)' }}>{state.error}</div>
        ) : null}
      </div>

      <Tag tone={STATUS_TONE[document.status]}>{STATUS_LABEL[document.status]}</Tag>

      {canDelete ? (
        <form action={formAction}>
          <input type="hidden" name="document_id" value={document.id} />
          <DeleteButton />
        </form>
      ) : null}
    </div>
  );
}

interface DocumentListProps {
  documents: DocumentListItem[];
  canDelete: boolean;
}

export function DocumentList({ documents, canDelete }: DocumentListProps) {
  if (documents.length === 0) {
    return (
      <EmptyState message="Aucun document. Ajoutez un contrat, un devis ou un tableau : vos agents pourront s'en servir." />
    );
  }

  return (
    <div>
      {documents.map((document) => (
        <DocumentRowItem key={document.id} document={document} canDelete={canDelete} />
      ))}
    </div>
  );
}
