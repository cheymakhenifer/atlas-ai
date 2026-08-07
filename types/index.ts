import type {
  ActivityRow,
  AdminAuditLogRow,
  AgentMemoryRow,
  AgentRow,
  AgentRunRow,
  AgentRunStatus,
  AgentRunTrigger,
  AgentStatus,
  AgentTemplateRow,
  CampaignRow,
  ChatMessageRow,
  ContractRow,
  DealRow,
  DecisionRow,
  DocumentListItem,
  DocumentRow,
  DocumentStatus,
  ExecutiveItemRow,
  IntegrationRow,
  ManagerReportRow,
  MemberRole,
  MembershipRow,
  MemoryKind,
  MemoryScope,
  MetricRow,
  OrderRow,
  OrganisationRow,
  PlatformAdminRow,
  ProfileRow,
  TagTone,
  TaskPriority,
  TaskRow,
  TaskStatus,
  WebhookEventRow,
} from './database';

export type {
  ActivityRow,
  AdminAuditLogRow,
  AgentMemoryRow,
  AgentRow,
  AgentRunRow,
  AgentRunStatus,
  AgentRunTrigger,
  AgentStatus,
  AgentTemplateRow,
  CampaignRow,
  ChatMessageRow,
  ContractRow,
  DealRow,
  DecisionRow,
  DocumentListItem,
  DocumentRow,
  DocumentStatus,
  ExecutiveItemRow,
  IntegrationRow,
  ManagerReportRow,
  MemberRole,
  MembershipRow,
  MemoryKind,
  MemoryScope,
  MetricRow,
  OrderRow,
  OrganisationRow,
  PlatformAdminRow,
  ProfileRow,
  TagTone,
  TaskPriority,
  TaskRow,
  TaskStatus,
  WebhookEventRow,
};

/** Organisation accessible à l'utilisateur, avec son rôle dans celle-ci. */
export interface OrganisationMembership {
  organisation: OrganisationRow;
  role: MemberRole;
}

/**
 * Contexte résolu à chaque requête serveur : qui est connecté, dans quelle
 * organisation, et à quelles autres organisations il a accès.
 */
export interface SessionContext {
  userId: string;
  email: string | null;
  profile: ProfileRow | null;
  organisation: OrganisationRow;
  role: MemberRole;
  organisations: OrganisationMembership[];
}

/**
 * Identifiants des agents. Le slug fait le lien base ↔ route ↔ style.
 * Doit rester aligné sur le catalogue `agent_templates` (migration 0001).
 */
export type AgentSlug =
  | 'ceo'
  | 'juridique'
  | 'commercial'
  | 'marketing'
  | 'finance'
  | 'rh'
  | 'assistant'
  | 'commandes';

/** Configuration purement visuelle d'un agent (pas de la donnée métier). */
export interface AgentPresentation {
  slug: AgentSlug;
  /** Route App Router correspondante. */
  href: string;
  /** Libellé de repli si l'agent n'existe pas encore en base. */
  fallbackName: string;
  /** Initiales affichées dans l'orbe. */
  initials: string;
  /** Classe de dégradé de l'orbe, définie dans globals.css. */
  orbClassName: string;
}
