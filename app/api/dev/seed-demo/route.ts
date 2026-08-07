import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

import { createClient } from '@/lib/supabase/server';

interface DemoAgent {
  slug: string;
  name: string;
  description: string;
  status: 'active' | 'idle' | 'attention';
  status_label: string;
  position: number;
}

const demoAgents: DemoAgent[] = [
  {
    slug: 'ceo',
    name: 'CEO IA',
    description: 'Arbitre les priorités, synthétise les rapports de managers et propose les décisions.',
    status: 'active' as const,
    status_label: 'Synthèse hebdo en cours',
    position: 1,
  },
  {
    slug: 'juridique',
    name: 'Manager Juridique',
    description: 'Suit les contrats, les échéances et les risques, et prépare les revues.',
    status: 'attention' as const,
    status_label: '1 clause à valider',
    position: 2,
  },
  {
    slug: 'commercial',
    name: 'Manager Commercial',
    description: 'Qualifie les leads, gère le pipeline et programme les relances.',
    status: 'active' as const,
    status_label: '6 relances programmées',
    position: 3,
  },
  {
    slug: 'marketing',
    name: 'Manager Marketing',
    description: 'Pilote les campagnes, le contenu et mesure la performance.',
    status: 'idle' as const,
    status_label: 'En pause',
    position: 4,
  },
  {
    slug: 'assistant',
    name: 'Assistant Exécutif',
    description: 'Gère l’agenda, les e-mails et la préparation des réunions.',
    status: 'active' as const,
    status_label: 'Agenda à jour',
    position: 5,
  },
  {
    slug: 'commandes',
    name: 'Manager Commandes',
    description: 'Suit les commandes, la logistique et la facturation.',
    status: 'active' as const,
    status_label: '27 commandes suivies',
    position: 6,
  },
];

export async function GET() {
  const supabase = createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ ok: false, error: 'Utilisateur non connecté.' }, { status: 401 });
  }

  const { data: existingMembership, error: membershipLookupError } = await supabase
    .from('memberships')
    .select('organisation_id')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (membershipLookupError) {
    return NextResponse.json({ ok: false, error: membershipLookupError.message }, { status: 500 });
  }

  let organisationId = (existingMembership as { organisation_id?: string } | null | undefined)?.organisation_id;

  if (!organisationId) {
    const { data: createdOrganisation, error: organisationError } = await supabase
      .from('organisations')
      .insert({ name: 'Organisation Démo', slug: 'demo' } as never)
      .select('id')
      .single();

    if (organisationError || !createdOrganisation) {
      return NextResponse.json({ ok: false, error: organisationError?.message ?? 'Création organisation impossible.' }, { status: 500 });
    }

    organisationId = (createdOrganisation as { id: string }).id;
  }

  const { error: membershipError } = await supabase
    .from('memberships')
    .upsert(
      { organisation_id: organisationId, user_id: user.id, role: 'owner' } as never,
      { onConflict: 'organisation_id,user_id' },
    );

  if (membershipError) {
    return NextResponse.json({ ok: false, error: membershipError.message }, { status: 500 });
  }

  const { error: agentsError } = await supabase
    .from('agents')
    .upsert(
      demoAgents.map((agent) => ({ ...agent, organisation_id: organisationId } as never)),
      { onConflict: 'organisation_id,slug' },
    );

  if (agentsError) {
    return NextResponse.json({ ok: false, error: agentsError.message }, { status: 500 });
  }

  const metrics = [
    { key: 'pipeline', label: 'Pipeline commercial', value: '148 200 €', delta_label: '↑ 12 % ce mois-ci', delta_direction: 'up', position: 1 },
    { key: 'contracts', label: 'Contrats en revue', value: '4', delta_label: '2 échéances < 5 jours', delta_direction: 'down', position: 2 },
    { key: 'orders', label: 'Commandes en cours', value: '27', delta_label: '3 prêtes à expédier', delta_direction: 'up', position: 3 },
    { key: 'ai_actions', label: 'Actions IA aujourd’hui', value: '63', delta_label: 'Toutes exécutées', delta_direction: 'up', position: 4 },
  ];

  const { error: metricsError } = await supabase
    .from('metrics')
    .upsert(
      metrics.map((metric) => ({ ...metric, organisation_id: organisationId } as never)),
      { onConflict: 'organisation_id,key' },
    );

  if (metricsError) {
    return NextResponse.json({ ok: false, error: metricsError.message }, { status: 500 });
  }

  const activities = [
    { agent_slug: 'commercial', message: 'Manager Commercial a qualifié le lead Atelier Nova et programmé un appel jeudi.', tone: 'green' },
    { agent_slug: 'juridique', message: 'Manager Juridique signale une clause de résiliation à revoir dans le contrat Delta Fret.', tone: 'amber' },
    { agent_slug: 'ceo', message: 'CEO IA a validé le plan d’action hebdomadaire et l’a transmis à l’équipe.', tone: 'blue' },
    { agent_slug: 'commandes', message: 'Manager Commandes a expédié la commande #4821 et notifié le client.', tone: 'blue' },
    { agent_slug: 'assistant', message: 'Assistant Exécutif a réorganisé votre agenda autour du point avec Delta Fret.', tone: 'neutral' },
  ];

  const { error: activitiesError } = await supabase
    .from('activities')
    .insert(activities.map((activity) => ({ ...activity, organisation_id: organisationId } as never)));

  if (activitiesError) {
    return NextResponse.json({ ok: false, error: activitiesError.message }, { status: 500 });
  }

  const decisions = [
    { title: 'Prioriser le contrat Delta Fret avant la prospection Atelier Nova', rationale: 'Fondé sur l’échéance juridique à 5 jours', status_label: 'À trancher', tone: 'amber' },
    { title: 'Suspendre la campagne marketing « Rentrée » — ROI sous le seuil', rationale: 'Recommandation du Manager Marketing', status_label: 'En attente', tone: 'blue' },
    { title: 'Valider le plan hebdomadaire transmis à l’équipe', rationale: 'Approuvé automatiquement selon les règles définies', status_label: 'Validé', tone: 'green' },
  ];

  const { error: decisionsError } = await supabase
    .from('decisions')
    .insert(decisions.map((decision) => ({ ...decision, organisation_id: organisationId } as never)));

  if (decisionsError) {
    return NextResponse.json({ ok: false, error: decisionsError.message }, { status: 500 });
  }

  const managerReports = [
    { agent_slug: 'juridique', label: 'Juridique', received_at: new Date().toISOString(), is_read: true },
    { agent_slug: 'commercial', label: 'Commercial', received_at: new Date().toISOString(), is_read: true },
    { agent_slug: 'marketing', label: 'Marketing', received_at: new Date().toISOString(), is_read: true },
    { agent_slug: 'commandes', label: 'Commandes', received_at: new Date().toISOString(), is_read: true },
  ];

  const { error: reportsError } = await supabase
    .from('manager_reports')
    .insert(managerReports.map((report) => ({ ...report, organisation_id: organisationId } as never)));

  if (reportsError) {
    return NextResponse.json({ ok: false, error: reportsError.message }, { status: 500 });
  }

  const contracts = [
    { title: 'Delta Fret — Accord cadre de transport', summary: 'Échéance de résiliation dans 5 jours', status_label: 'Urgent', tone: 'red', due_at: new Date(Date.now() + 5 * 86400000).toISOString() },
    { title: 'Atelier Nova — NDA prospection', summary: 'En attente de signature', status_label: 'En cours', tone: 'amber', due_at: new Date(Date.now() + 20 * 86400000).toISOString() },
    { title: 'Studio Lumen — Prestation de service', summary: 'Renouvellement tacite en janvier', status_label: 'Actif', tone: 'green', due_at: null },
    { title: 'Fournisseur Kairo — Achat matériel', summary: 'Clause de garantie à clarifier', status_label: 'À revoir', tone: 'blue', due_at: null },
  ];

  const { error: contractsError } = await supabase
    .from('contracts')
    .insert(contracts.map((contract) => ({ ...contract, organisation_id: organisationId } as never)));

  if (contractsError) {
    return NextResponse.json({ ok: false, error: contractsError.message }, { status: 500 });
  }

  const deals = [
    { name: 'Atelier Nova', stage_label: 'Qualification — appel prévu jeudi', amount_cents: 1800000, currency: 'EUR' },
    { name: 'Delta Fret', stage_label: 'Négociation — en attente juridique', amount_cents: 6400000, currency: 'EUR' },
    { name: 'Studio Lumen', stage_label: 'Proposition envoyée', amount_cents: 2250000, currency: 'EUR' },
    { name: 'Groupe Verdier', stage_label: 'Closing — signature attendue', amount_cents: 4370000, currency: 'EUR' },
  ];

  const { error: dealsError } = await supabase
    .from('deals')
    .insert(deals.map((deal) => ({ ...deal, organisation_id: organisationId } as never)));

  if (dealsError) {
    return NextResponse.json({ ok: false, error: dealsError.message }, { status: 500 });
  }

  const campaigns = [
    { name: 'Rentrée B2B — LinkedIn Ads', summary: 'ROI sous le seuil, en pause recommandée', status_label: 'À revoir', tone: 'amber' },
    { name: 'Newsletter mensuelle', summary: 'Taux d’ouverture 38 %', status_label: 'Active', tone: 'green' },
    { name: 'Étude de cas Delta Fret', summary: 'Brouillon en relecture', status_label: 'Brouillon', tone: 'blue' },
  ];

  const { error: campaignsError } = await supabase
    .from('campaigns')
    .insert(campaigns.map((campaign) => ({ ...campaign, organisation_id: organisationId } as never)));

  if (campaignsError) {
    return NextResponse.json({ ok: false, error: campaignsError.message }, { status: 500 });
  }

  const orders = [
    { reference: '#4821', customer: 'Groupe Verdier', summary: 'Expédiée, suivi transmis au client', status_label: 'Expédiée', tone: 'green' },
    { reference: '#4822', customer: 'Studio Lumen', summary: 'En préparation', status_label: 'En cours', tone: 'blue' },
    { reference: '#4823', customer: 'Delta Fret', summary: 'Bloquée — attente validation contrat', status_label: 'Bloquée', tone: 'red' },
  ];

  const { error: ordersError } = await supabase
    .from('orders')
    .insert(orders.map((order) => ({ ...order, organisation_id: organisationId } as never)));

  if (ordersError) {
    return NextResponse.json({ ok: false, error: ordersError.message }, { status: 500 });
  }

  const executiveItems = [
    { title: 'Point Delta Fret (juridique + commercial)', summary: 'Brief préparé par l’assistant', status_label: 'Préparé', tone: 'blue', scheduled_at: new Date(Date.now() + 10 * 3600000).toISOString() },
    { title: 'Appel de qualification Atelier Nova', summary: 'Notes du Manager Commercial jointes', status_label: 'Préparé', tone: 'blue', scheduled_at: new Date(Date.now() + 14 * 3600000).toISOString() },
    { title: '3 e-mails en attente de votre validation', summary: 'Réponses rédigées, ton à confirmer', status_label: 'À valider', tone: 'amber', scheduled_at: null },
  ];

  const { error: executiveError } = await supabase
    .from('executive_items')
    .insert(executiveItems.map((item) => ({ ...item, organisation_id: organisationId } as never)));

  if (executiveError) {
    return NextResponse.json({ ok: false, error: executiveError.message }, { status: 500 });
  }

  const integrations = [
    { name: 'n8n', description: 'Orchestrateur des workflows — déclenche les agents et connecte les outils', status: 'connected', status_label: 'Connecté' },
    { name: 'Notion', description: 'Base documentaire — contrats, notes, base de connaissance', status: 'connected', status_label: 'Connecté' },
    { name: 'Supabase', description: 'Base de données relationnelle', status: 'connected', status_label: 'Connecté' },
  ];

  const { error: integrationsError } = await supabase
    .from('integrations')
    .insert(integrations.map((item) => ({ ...item, organisation_id: organisationId } as never)));

  if (integrationsError) {
    return NextResponse.json({ ok: false, error: integrationsError.message }, { status: 500 });
  }

  revalidatePath('/', 'layout');
  revalidatePath('/dashboard');

  return NextResponse.json({ ok: true, organisationId, userId: user.id });
}
