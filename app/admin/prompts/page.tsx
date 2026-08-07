import type { Metadata } from 'next';

import { TemplateEditor } from '@/components/admin/template-editor';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { SectionHead } from '@/components/ui/section-head';
import { auditAdminAccess, requirePlatformAdmin } from '@/lib/admin/session';
import { getAgentTemplates } from '@/lib/queries';

export const metadata: Metadata = { title: 'Prompts — Console Atlas' };

export default async function AdminPromptsPage() {
  const admin = await requirePlatformAdmin();
  const templates = await getAgentTemplates();

  await auditAdminAccess(admin.userId, 'view_agent_templates');

  return (
    <>
      <PageHeader
        title="Prompts du catalogue"
        subtitle="Comportement par défaut des agents installés chez les nouveaux clients"
      />

      {templates.map((template) => (
        <Card key={template.slug} style={{ marginBottom: 14 }}>
          <SectionHead
            title={template.name}
            aside={<span className="list-meta">{template.slug}</span>}
          />
          <TemplateEditor template={template} />
        </Card>
      ))}
    </>
  );
}
