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

/** Colonnes toujours générées par la base : jamais requises à l'insertion. */
type Generated = 'id' | 'created_at' | 'updated_at';

/**
 * Colonnes optionnelles à l'insertion = celles générées par la base, plus
 * celles qui portent un `default` dans le schéma (`Defaulted`).
 *
 * Sans ce second paramètre, TypeScript exigeait toutes les colonnes à
 * l'insertion — y compris celles que Postgres remplit seul (`status`, `tone`,
 * `position`…). Chaque écriture devait alors être castée `as never`, ce qui
 * désactivait la vérification de type sur 100 % des écritures de l'application.
 */
type TableDef<Row, Defaulted extends keyof Row = never> = {
  Row: Row;
  Insert: Omit<Row, Extract<Generated, keyof Row> | Defaulted> &
    Partial<Pick<Row, Extract<Generated, keyof Row> | Defaulted>>;
  Update: Partial<Row>;
  /**
   * Requis par le contrat `GenericTable` de `supabase-js`. Sans cette clé, le
   * schéma entier ne satisfait plus `GenericSchema` : le client retombe
   * silencieusement sur `never` pour toutes les écritures — c'est ce qui
   * imposait un `as never` sur chaque insert dans la version précédente.
   * Vide ici : les jointures sont faites explicitement, jamais via l'imbrication
   * automatique de PostgREST.
   */
  Relationships: [];
};

export type OrganisationRow = {
  id: string;
  name: string;
  slug: string;
  created_at: string;
};

export type ProfileRow = {
  /** Égal à auth.users.id */
  id: string;
  full_name: string | null;
  job_title: string | null;
  avatar_url: string | null;
  created_at: string;
};

export type MembershipRow = {
  id: string;
  organisation_id: string;
  user_id: string;
  role: MemberRole;
  created_at: string;
};

export type AgentRow = {
  id: string;
  organisation_id: string;
  /** Identifiant stable utilisé par le routing et la config d'affichage. */
  slug: string;
  name: string;
  description: string | null;
  status: AgentStatus;
  status_label: string | null;
  position: number;
  /**
   * Prompt système propre à ce client, copié du catalogue à l'installation.
   * Permet d'ajuster un agent pour une organisation sans toucher au template
   * global, et rend les prompts administrables sans redéploiement.
   */
  system_prompt: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * Catalogue global des agents disponibles (non cloisonné par organisation).
 * Source de vérité dont dérive l'équipe installée chez chaque client.
 */
export type AgentTemplateRow = {
  slug: string;
  name: string;
  description: string | null;
  system_prompt: string;
  /** Installé automatiquement à la création d'une organisation. */
  is_default: boolean;
  position: number;
  created_at: string;
  updated_at: string;
};

export type MetricRow = {
  id: string;
  organisation_id: string;
  key: string;
  label: string;
  value: string;
  delta_label: string | null;
  delta_direction: DeltaDirection;
  position: number;
  created_at: string;
};

export type ActivityRow = {
  id: string;
  organisation_id: string;
  agent_slug: string | null;
  /** Texte affiché dans le flux d'activité. */
  message: string;
  tone: TagTone;
  created_at: string;
};

export type DecisionRow = {
  id: string;
  organisation_id: string;
  title: string;
  rationale: string | null;
  status_label: string;
  tone: TagTone;
  created_at: string;
};

export type ManagerReportRow = {
  id: string;
  organisation_id: string;
  agent_slug: string;
  label: string;
  received_at: string;
  is_read: boolean;
  created_at: string;
};

export type ContractRow = {
  id: string;
  organisation_id: string;
  title: string;
  summary: string | null;
  status_label: string;
  tone: TagTone;
  due_at: string | null;
  created_at: string;
};

export type DealRow = {
  id: string;
  organisation_id: string;
  name: string;
  stage_label: string | null;
  /** Montant en centimes pour éviter les erreurs d'arrondi. */
  amount_cents: number;
  currency: string;
  created_at: string;
};

export type CampaignRow = {
  id: string;
  organisation_id: string;
  name: string;
  summary: string | null;
  status_label: string;
  tone: TagTone;
  created_at: string;
};

export type OrderRow = {
  id: string;
  organisation_id: string;
  reference: string;
  customer: string;
  summary: string | null;
  status_label: string;
  tone: TagTone;
  created_at: string;
};

export type ExecutiveItemRow = {
  id: string;
  organisation_id: string;
  title: string;
  summary: string | null;
  status_label: string;
  tone: TagTone;
  scheduled_at: string | null;
  created_at: string;
};

export type IntegrationRow = {
  id: string;
  organisation_id: string;
  name: string;
  description: string | null;
  status: IntegrationStatus;
  status_label: string;
  created_at: string;
};

export type ChatMessageRow = {
  id: string;
  organisation_id: string;
  user_id: string;
  agent_slug: string;
  role: ChatRole;
  content: string;
  /** Exécution d'agent ayant produit ce message. Null pour les messages utilisateur. */
  run_id: string | null;
  created_at: string;
};

/** Déclencheur d'un tour d'agent. */
export type AgentRunTrigger = 'chat' | 'task' | 'delegation' | 'schedule' | 'system';

/** Cycle de vie d'un tour d'agent. */
export type AgentRunStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';

/** États pour lesquels un travail est encore en cours côté moteur. */
export const OPEN_RUN_STATUSES = ['queued', 'running'] as const;

/**
 * Registre d'exécution : une ligne par tour d'agent.
 * Sert au suivi d'avancement, au débogage et à la mesure des coûts par client.
 */
export type AgentRunRow = {
  id: string;
  organisation_id: string;
  agent_slug: string;
  trigger: AgentRunTrigger;
  status: AgentRunStatus;
  /** Null quand le tour est déclenché par le système ou par un autre agent. */
  requested_by: string | null;
  input: Record<string, unknown>;
  output: Record<string, unknown> | null;
  error: string | null;
  model: string | null;
  tokens_in: number | null;
  tokens_out: number | null;
  /** Coût en dollars. `numeric` en base : jamais de flottant sur de la monnaie. */
  cost_usd: number | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Cycle de vie d'une tâche. */
export type TaskStatus =
  | 'todo'
  | 'in_progress'
  | 'waiting_validation'
  | 'done'
  | 'failed'
  | 'cancelled';

export type TaskPriority = 'low' | 'normal' | 'high' | 'urgent';

/** Statuts pour lesquels la tâche est encore du travail en cours. */
export const OPEN_TASK_STATUSES = ['todo', 'in_progress', 'waiting_validation'] as const;

/**
 * Unité de travail déléguée.
 *
 * C'est le support de la délégation : le CEO crée une tâche et l'assigne à un
 * manager, qu'Atlas déclenche automatiquement. Sans cette table, un agent peut
 * répondre mais ne peut pas faire agir un autre agent.
 */
export type TaskRow = {
  id: string;
  organisation_id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  /** Agent à l'origine. Exclusif avec `created_by_user`. */
  created_by_agent: string | null;
  created_by_user: string | null;
  /** Manager en charge. Null si la tâche n'est pas encore attribuée. */
  assigned_agent: string | null;
  requires_validation: boolean;
  validated_at: string | null;
  validated_by: string | null;
  /** Ce que l'agent a produit. */
  result: string | null;
  parent_task_id: string | null;
  /** Profondeur dans la chaîne de délégation. Plafonnée à 3 en base. */
  depth: number;
  run_id: string | null;
  due_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Portée d'un souvenir : partagé par tous les agents, ou propre à l'un d'eux. */
export type MemoryScope = 'organisation' | 'agent';

export type MemoryKind = 'fact' | 'preference' | 'decision' | 'summary' | 'contact';

/**
 * Mémoire persistante d'un agent.
 *
 * Sans elle, chaque conversation repart des 20 derniers messages du fil : les
 * agents ne connaissent ni les clients, ni les décisions passées, ni la façon
 * de travailler du dirigeant. C'est ce qui sépare un assistant d'un salarié.
 */
export type AgentMemoryRow = {
  id: string;
  organisation_id: string;
  scope: MemoryScope;
  /** Renseigné uniquement quand `scope` vaut `agent`. */
  agent_slug: string | null;
  kind: MemoryKind;
  content: string;
  /** 1 (anecdotique) à 5 (structurant). Pilote ce qui remonte dans le contexte. */
  importance: number;
  source: 'agent' | 'user' | 'system';
  source_run_id: string | null;
  /** Un souvenir périmé n'est plus injecté. */
  expires_at: string | null;
  content_hash: string;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Cycle de vie d'un document téléversé. */
export type DocumentStatus = 'uploaded' | 'processing' | 'ready' | 'failed';

/**
 * Document de l'entreprise, exploitable par les agents.
 *
 * Le fichier vit dans le bucket privé `documents`, préfixé par l'identifiant de
 * l'organisation. `extracted_text` est produit par n8n et injecté dans le
 * contexte des agents, dans la limite d'un budget de caractères.
 */
export type DocumentRow = {
  id: string;
  organisation_id: string;
  name: string;
  mime_type: string;
  size_bytes: number;
  storage_path: string;
  status: DocumentStatus;
  extracted_text: string | null;
  extraction_error: string | null;
  summary: string | null;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * Document tel qu'affiché dans les listes.
 *
 * `extracted_text` est exclu : il peut peser des centaines de milliers de
 * caractères et n'a aucun usage à l'écran. Seul le moteur le lit, au moment de
 * composer le contexte d'un agent.
 */
export type DocumentListItem = Omit<DocumentRow, 'extracted_text'>;

/** Compte disposant d'un droit de regard sur toute la plateforme. */
export type PlatformAdminRow = {
  user_id: string;
  note: string | null;
  created_at: string;
};

/**
 * Trace des consultations d'un super-administrateur.
 *
 * Contrepartie du droit de regard : lire les conversations d'un client est
 * intrusif et doit laisser une trace consultable.
 */
export type AdminAuditLogRow = {
  id: string;
  admin_user_id: string;
  organisation_id: string | null;
  action: string;
  detail: Record<string, unknown>;
  created_at: string;
};

/** Déduplication des webhooks entrants (n8n réessaie en cas d'échec réseau). */
export type WebhookEventRow = {
  event_id: string;
  source: string;
  kind: string;
  organisation_id: string | null;
  received_at: string;
};

/**
 * Le second paramètre de `TableDef` liste les colonnes qui portent un `default`
 * en base : elles deviennent optionnelles à l'insertion. Cette liste doit
 * rester alignée sur `schema.sql` et les migrations.
 */
export type Database = {
  public: {
    Tables: {
      organisations: TableDef<OrganisationRow>;
      profiles: TableDef<ProfileRow, 'full_name' | 'job_title' | 'avatar_url'>;
      memberships: TableDef<MembershipRow, 'role'>;
      agent_templates: TableDef<
        AgentTemplateRow,
        'description' | 'system_prompt' | 'is_default' | 'position'
      >;
      agents: TableDef<
        AgentRow,
        'description' | 'status' | 'status_label' | 'position' | 'system_prompt'
      >;
      metrics: TableDef<MetricRow, 'delta_label' | 'delta_direction' | 'position'>;
      activities: TableDef<ActivityRow, 'agent_slug' | 'tone'>;
      decisions: TableDef<DecisionRow, 'rationale' | 'tone'>;
      manager_reports: TableDef<ManagerReportRow, 'received_at' | 'is_read'>;
      contracts: TableDef<ContractRow, 'summary' | 'tone' | 'due_at'>;
      deals: TableDef<DealRow, 'stage_label' | 'amount_cents' | 'currency'>;
      campaigns: TableDef<CampaignRow, 'summary' | 'tone'>;
      orders: TableDef<OrderRow, 'summary' | 'tone'>;
      executive_items: TableDef<ExecutiveItemRow, 'summary' | 'tone' | 'scheduled_at'>;
      integrations: TableDef<IntegrationRow, 'description' | 'status'>;
      chat_messages: TableDef<ChatMessageRow, 'run_id'>;
      agent_runs: TableDef<
        AgentRunRow,
        | 'trigger'
        | 'status'
        | 'requested_by'
        | 'input'
        | 'output'
        | 'error'
        | 'model'
        | 'tokens_in'
        | 'tokens_out'
        | 'cost_usd'
        | 'started_at'
        | 'finished_at'
      >;
      webhook_events: TableDef<WebhookEventRow, 'source' | 'organisation_id' | 'received_at'>;
      documents: TableDef<
        DocumentRow,
        | 'size_bytes'
        | 'status'
        | 'extracted_text'
        | 'extraction_error'
        | 'summary'
        | 'uploaded_by'
      >;
      platform_admins: TableDef<PlatformAdminRow, 'note'>;
      admin_audit_log: TableDef<AdminAuditLogRow, 'organisation_id' | 'detail'>;
      agent_memories: TableDef<
        AgentMemoryRow,
        | 'scope'
        | 'agent_slug'
        | 'kind'
        | 'importance'
        | 'source'
        | 'source_run_id'
        | 'expires_at'
        | 'last_used_at'
      >;
      tasks: TableDef<
        TaskRow,
        | 'description'
        | 'status'
        | 'priority'
        | 'created_by_agent'
        | 'created_by_user'
        | 'assigned_agent'
        | 'requires_validation'
        | 'validated_at'
        | 'validated_by'
        | 'result'
        | 'parent_task_id'
        | 'depth'
        | 'run_id'
        | 'due_at'
      >;
    };
    Views: Record<string, never>;
    Functions: {
      current_organisation_ids: {
        Args: Record<string, never>;
        Returns: string[];
      };
      is_organisation_admin: {
        Args: { target_organisation: string };
        Returns: boolean;
      };
      /** Porte unique de création d'organisation. Renvoie l'identifiant créé. */
      create_organisation: {
        Args: { p_name: string; p_slug?: string | null };
        Returns: string;
      };
      /**
       * Installe les agents du catalogue absents d'une organisation existante
       * et comble les prompts système manquants (migration 0003).
       */
      sync_organisation_agents: {
        Args: { p_organisation_id: string };
        Returns: { installed: number; prompts_filled: number };
      };
      /** Clôture un tour d'agent et publie sa réponse. Réservée au service_role. */
      complete_agent_run: {
        Args: {
          p_run_id: string;
          p_reply?: string | null;
          p_output?: Record<string, unknown> | null;
          p_model?: string | null;
          p_tokens_in?: number | null;
          p_tokens_out?: number | null;
          p_cost_usd?: number | null;
          p_activity?: string | null;
          p_activity_tone?: TagTone;
        };
        Returns: string | null;
      };
      /** Marque un tour d'agent en échec. Réservée au service_role. */
      fail_agent_run: {
        Args: { p_run_id: string; p_error: string };
        Returns: undefined;
      };
      /** Clôt les documents restés en analyse trop longtemps (n8n muet). */
      expire_stale_documents: {
        Args: { p_organisation_id: string; p_older_than?: string };
        Returns: number;
      };
      /** Clôt les exécutions restées ouvertes trop longtemps (n8n muet). */
      expire_stale_agent_runs: {
        Args: { p_organisation_id: string; p_older_than?: string };
        Returns: number;
      };
      /** Crée une tâche déléguée, garde-fous compris. Réservée au service_role. */
      create_agent_task: {
        Args: {
          p_organisation_id: string;
          p_title: string;
          p_description?: string | null;
          p_assigned_agent?: string | null;
          p_created_by_agent?: string | null;
          p_created_by_user?: string | null;
          p_priority?: TaskPriority;
          p_requires_validation?: boolean;
          p_parent_task_id?: string | null;
          p_run_id?: string | null;
          p_due_at?: string | null;
        };
        Returns: TaskRow;
      };
      /** Met à jour l'avancement d'une tâche. Réservée au service_role. */
      update_agent_task: {
        Args: {
          p_task_id: string;
          p_status?: TaskStatus | null;
          p_result?: string | null;
          p_assigned_agent?: string | null;
        };
        Returns: TaskRow;
      };
      /** Décision du dirigeant sur une tâche en attente de validation. */
      decide_task: {
        Args: { p_task_id: string; p_approve: boolean };
        Returns: TaskRow;
      };
      /** Enregistre un souvenir. Déduplique sur le contenu normalisé. */
      remember: {
        Args: {
          p_organisation_id: string;
          p_content: string;
          p_kind?: MemoryKind;
          p_scope?: MemoryScope;
          p_agent_slug?: string | null;
          p_importance?: number;
          p_expires_at?: string | null;
          p_source_run_id?: string | null;
        };
        Returns: AgentMemoryRow;
      };
      /** Clôture l'extraction d'un document. Réservée au service_role. */
      complete_document_extraction: {
        Args: {
          p_document_id: string;
          p_text?: string | null;
          p_summary?: string | null;
          p_error?: string | null;
        };
        Returns: DocumentRow;
      };
      /** Le compte connecté est-il super-administrateur de la plateforme ? */
      is_platform_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      /** Souvenirs pertinents pour un agent, triés par importance puis récence. */
      recall: {
        Args: { p_organisation_id: string; p_agent_slug?: string | null; p_limit?: number };
        Returns: AgentMemoryRow[];
      };
    };
    Enums: {
      agent_status: AgentStatus;
      member_role: MemberRole;
      tag_tone: TagTone;
      delta_direction: DeltaDirection;
      integration_status: IntegrationStatus;
      chat_role: ChatRole;
    };
    CompositeTypes: Record<string, never>;
  };
};
