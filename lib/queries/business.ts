import { createClient } from '@/lib/supabase/server';
import { unwrapList } from '@/lib/queries/helpers';
import type {
  CampaignRow,
  ContractRow,
  DealRow,
  ExecutiveItemRow,
  IntegrationRow,
  OrderRow,
} from '@/types';

/** Manager Juridique — contrats suivis. */
export async function getContracts(organisationId: string): Promise<ContractRow[]> {
  const supabase = createClient();
  const result = await supabase
    .from('contracts')
    .select('*')
    .eq('organisation_id', organisationId)
    .order('due_at', { ascending: true, nullsFirst: false });

  return unwrapList(result, 'contrats');
}

/** Manager Commercial — pipeline. */
export async function getDeals(organisationId: string): Promise<DealRow[]> {
  const supabase = createClient();
  const result = await supabase
    .from('deals')
    .select('*')
    .eq('organisation_id', organisationId)
    .order('amount_cents', { ascending: false });

  return unwrapList(result, 'pipeline');
}

/** Manager Marketing — campagnes. */
export async function getCampaigns(organisationId: string): Promise<CampaignRow[]> {
  const supabase = createClient();
  const result = await supabase
    .from('campaigns')
    .select('*')
    .eq('organisation_id', organisationId)
    .order('created_at', { ascending: false });

  return unwrapList(result, 'campagnes');
}

/** Manager Commandes — commandes en cours. */
export async function getOrders(organisationId: string): Promise<OrderRow[]> {
  const supabase = createClient();
  const result = await supabase
    .from('orders')
    .select('*')
    .eq('organisation_id', organisationId)
    .order('created_at', { ascending: false });

  return unwrapList(result, 'commandes');
}

/** Assistant Exécutif — agenda et validations du jour. */
export async function getExecutiveItems(organisationId: string): Promise<ExecutiveItemRow[]> {
  const supabase = createClient();
  const result = await supabase
    .from('executive_items')
    .select('*')
    .eq('organisation_id', organisationId)
    .order('scheduled_at', { ascending: true, nullsFirst: false });

  return unwrapList(result, 'agenda');
}

/** Intégrations branchées sur l'organisation. */
export async function getIntegrations(organisationId: string): Promise<IntegrationRow[]> {
  const supabase = createClient();
  const result = await supabase
    .from('integrations')
    .select('*')
    .eq('organisation_id', organisationId)
    .order('name', { ascending: true });

  return unwrapList(result, 'intégrations');
}
