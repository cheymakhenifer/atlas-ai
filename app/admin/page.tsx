import type { Metadata } from 'next';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ListRow } from '@/components/ui/list-row';
import { PageHeader } from '@/components/ui/page-header';
import { SectionHead } from '@/components/ui/section-head';
import { Tag } from '@/components/ui/tag';
import { auditAdminAccess, requirePlatformAdmin } from '@/lib/admin/session';
import { formatRelativeTime, formatUsd } from '@/lib/format';
import { getAllOrganisations } from '@/lib/queries';

export const metadata: Metadata = { title: 'Clients — Console Atlas' };

export default async function AdminHomePage() {
  const admin = await requirePlatformAdmin();
  const organisations = await getAllOrganisations();

  await auditAdminAccess(admin.userId, 'list_organisations', null, {
    count: organisations.length,
  });

  const totalCost = organisations.reduce((sum, entry) => sum + entry.costUsd, 0);
  const totalRuns = organisations.reduce((sum, entry) => sum + entry.runs, 0);
  const totalFailed = organisations.reduce((sum, entry) => sum + entry.failedRuns, 0);

  return (
    <>
      <PageHeader
        title="Clients"
        subtitle={`${organisations.length} organisation${organisations.length > 1 ? 's' : ''} · ${totalRuns} exécution${totalRuns > 1 ? 's' : ''} · ${formatUsd(totalCost)}`}
      />

      {totalFailed > 0 ? (
        <Card style={{ marginBottom: 14 }}>
          <div className="kpi-label">Exécutions en échec</div>
          <div className="kpi-value">{totalFailed}</div>
          <div className="kpi-delta down">Sur l&apos;ensemble des clients</div>
        </Card>
      ) : null}

      <Card>
        <SectionHead title="Organisations" />
        {organisations.length === 0 ? (
          <EmptyState message="Aucun client pour l'instant." />
        ) : (
          organisations.map((entry) => (
            <ListRow
              key={entry.organisation.id}
              title={entry.organisation.name}
              meta={[
                `${entry.members} membre${entry.members > 1 ? 's' : ''}`,
                `${entry.runs} exécution${entry.runs > 1 ? 's' : ''}`,
                entry.failedRuns > 0 ? `${entry.failedRuns} en échec` : null,
                entry.lastActivityAt
                  ? `actif ${formatRelativeTime(entry.lastActivityAt).toLowerCase()}`
                  : 'jamais actif',
              ]
                .filter(Boolean)
                .join(' · ')}
              trailing={
                <Tag tone={entry.costUsd > 0 ? 'blue' : 'neutral'}>
                  {entry.costUsd > 0 ? formatUsd(entry.costUsd) : '—'}
                </Tag>
              }
            />
          ))
        )}
      </Card>
    </>
  );
}
