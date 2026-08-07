import type { Metadata } from 'next';

import { DocumentList } from '@/components/documents/document-list';
import { DocumentUpload } from '@/components/documents/document-upload';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { SectionHead } from '@/components/ui/section-head';
import { getDocuments } from '@/lib/queries';
import { requireSessionContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Documents — Atlas AI' };

/**
 * Documents de l'entreprise.
 *
 * Un document déposé ici est analysé par n8n, puis son texte devient
 * consultable par tous les agents. C'est le moyen le plus direct de leur donner
 * du contexte métier sans passer par une intégration.
 */
export default async function DocumentsPage() {
  const { organisation, role } = await requireSessionContext();
  const canManage = role === 'owner' || role === 'admin';
  const documents = await getDocuments(organisation.id);

  const ready = documents.filter((document) => document.status === 'ready').length;

  return (
    <>
      <PageHeader
        title="Documents"
        chip={organisation.name}
        subtitle={
          documents.length === 0
            ? 'Contrats, devis, tableaux : vos agents s’en serviront'
            : `${ready} document${ready > 1 ? 's' : ''} exploitable${ready > 1 ? 's' : ''} sur ${documents.length}`
        }
      />

      <Card>
        <SectionHead title="Bibliothèque" />
        {canManage ? <DocumentUpload /> : null}
        <DocumentList documents={documents} canDelete={canManage} />
      </Card>
    </>
  );
}
