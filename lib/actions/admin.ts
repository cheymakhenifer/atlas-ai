'use server';

import { revalidatePath } from 'next/cache';

import { auditAdminAccess, requirePlatformAdmin } from '@/lib/admin/session';
import { createClient } from '@/lib/supabase/server';

export interface TemplateFormState {
  error?: string;
  notice?: string;
}

/**
 * Modifie le prompt d'un agent du catalogue.
 *
 * L'écriture passe par la session de l'administrateur, pas par le client
 * d'administration : c'est la policy `agent_templates_platform_write`
 * (migration 0007) qui autorise, en base. Un compte retiré de
 * `platform_admins` perd l'accès immédiatement, sans redéploiement.
 *
 * Le changement n'affecte QUE les organisations créées ensuite : les agents
 * déjà installés gardent leur propre prompt. C'est délibéré — modifier le
 * catalogue ne doit pas changer le comportement des agents d'un client en
 * production sans qu'il l'ait demandé.
 */
export async function updateAgentTemplate(
  _previousState: TemplateFormState,
  formData: FormData,
): Promise<TemplateFormState> {
  const slug = String(formData.get('slug') ?? '').trim();
  const systemPrompt = String(formData.get('system_prompt') ?? '').trim();

  if (!slug) return { error: 'Agent introuvable.' };
  if (!systemPrompt) return { error: 'Le prompt ne peut pas être vide.' };
  if (systemPrompt.length > 20000) {
    return { error: 'Prompt trop long (20 000 caractères maximum).' };
  }

  const admin = await requirePlatformAdmin();
  const supabase = createClient();

  const { error } = await supabase
    .from('agent_templates')
    .update({ system_prompt: systemPrompt })
    .eq('slug', slug);

  if (error) {
    console.error('[updateAgentTemplate] échec', { slug, message: error.message });
    return { error: "Le prompt n'a pas pu être enregistré." };
  }

  await auditAdminAccess(admin.userId, 'update_agent_template', null, {
    slug,
    length: systemPrompt.length,
  });

  revalidatePath('/admin/prompts');
  return { notice: 'Prompt enregistré. Il s’appliquera aux prochaines organisations créées.' };
}
