/**
 * Typage du schéma Supabase.
 *
 * Ce fichier est écrit à la main pour amorcer le projet. Dès que le schéma est
 * appliqué sur le projet Supabase, il peut être régénéré automatiquement :
 *
 *   npm run db:types
 *
 * Toutes les tables métier portent `organisation_id` : c'est la clé du
 * cloisonnement multi-tenant, appliqué côté base par les policies RLS.
 */

export type AgentStatus = 'active' | 'idle' | 'attention';
export type TagTone = 'red' | 'amber' | 'green' | 'blue' | 'neutral';
export type DeltaDirection = 'up' | 'down' | 'neutral';
export type MemberRole = 'owner' | 'admin' | 'member' | 'viewer';
export type ChatRole = 'user' | 'assistant';
export type IntegrationStatus = 'connected' | 'planned' | 'error';

/** Colonnes générées par la base (id, timestamps) : optionnelles à l'insertion. */
type Generated = 'id' | 'created_at';

type TableDef<Row, Optional extends keyof Row = Extract<Generated, keyof Row>> = {
  Row: Row;
  Insert: Omit<Row, Optional> & Partial<Pick<Row, Optional>>;
  Update: Partial<Row>;
};

export interface OrganisationRow {
  id: string;
  name: string;
  slug: string;
  created_at: string;
}

export interface ProfileRow {
  /** Égal à auth.users.id */
  id: string;
  full_name: string | null;
  job_title: string | null;
  avatar_url: string | null;
  created_at: string;
}

export interface MembershipRow {
  id: string;
  organisation_id: string;
  user_id: string;
  role: MemberRole;
  created_at: string;
}

export interface AgentRow {
  id: string;
  organisation_id: string;
  /** Identifiant stable utilisé par le routing et la config d'affichage. */
  slug: string;
  name: string;
  description: string | null;
  status: AgentStatus;
  status_label: string | null;
  position: number;
  created_at: string;
}

export interface MetricRow {
  id: string;
  organisation_id: string;
  key: string;
  label: string;
  value: string;
  delta_label: string | null;
  delta_direction: DeltaDirection;
  position: number;
  created_at: string;
}

export interface ActivityRow {
  id: string;
  organisation_id: string;
  agent_slug: string | null;
  /** Texte affiché dans le flux d'activité. */
  message: string;
  tone: TagTone;
  created_at: string;
}

export interface DecisionRow {
  id: string;
  organisation_id: string;
  title: string;
  rationale: string | null;
  status_label: string;
  tone: TagTone;
  created_at: string;
}

export interface ManagerReportRow {
  id: string;
  organisation_id: string;
  agent_slug: string;
  label: string;
  received_at: string;
  is_read: boolean;
  created_at: string;
}

export interface ContractRow {
  id: string;
  organisation_id: string;
  title: string;
  summary: string | null;
  status_label: string;
  tone: TagTone;
  due_at: string | null;
  created_at: string;
}

export interface DealRow {
  id: string;
  organisation_id: string;
  name: string;
  stage_label: string | null;
  /** Montant en centimes pour éviter les erreurs d'arrondi. */
  amount_cents: number;
  currency: string;
  created_at: string;
}

export interface CampaignRow {
  id: string;
  organisation_id: string;
  name: string;
  summary: string | null;
  status_label: string;
  tone: TagTone;
  created_at: string;
}

export interface OrderRow {
  id: string;
  organisation_id: string;
  reference: string;
  customer: string;
  summary: string | null;
  status_label: string;
  tone: TagTone;
  created_at: string;
}

export interface ExecutiveItemRow {
  id: string;
  organisation_id: string;
  title: string;
  summary: string | null;
  status_label: string;
  tone: TagTone;
  scheduled_at: string | null;
  created_at: string;
}

export interface IntegrationRow {
  id: string;
  organisation_id: string;
  name: string;
  description: string | null;
  status: IntegrationStatus;
  status_label: string;
  created_at: string;
}

export interface ChatMessageRow {
  id: string;
  organisation_id: string;
  user_id: string;
  agent_slug: string;
  role: ChatRole;
  content: string;
  created_at: string;
}

export interface Database {
  public: {
    Tables: {
      organisations: TableDef<OrganisationRow>;
      profiles: TableDef<ProfileRow, 'created_at' | 'full_name' | 'job_title' | 'avatar_url'>;
      memberships: TableDef<MembershipRow>;
      agents: TableDef<AgentRow>;
      metrics: TableDef<MetricRow>;
      activities: TableDef<ActivityRow>;
      decisions: TableDef<DecisionRow>;
      manager_reports: TableDef<ManagerReportRow>;
      contracts: TableDef<ContractRow>;
      deals: TableDef<DealRow>;
      campaigns: TableDef<CampaignRow>;
      orders: TableDef<OrderRow>;
      executive_items: TableDef<ExecutiveItemRow>;
      integrations: TableDef<IntegrationRow>;
      chat_messages: TableDef<ChatMessageRow>;
    };
    Views: Record<string, never>;
    Functions: {
      current_organisation_ids: {
        Args: Record<string, never>;
        Returns: string[];
      };
    };
    Enums: {
      agent_status: AgentStatus;
      member_role: MemberRole;
      tag_tone: TagTone;
    };
    CompositeTypes: Record<string, never>;
  };
}
