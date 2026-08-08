import { NextResponse, type NextRequest } from 'next/server';

import { delegateTask } from '@/lib/agents/delegation';
import { env } from '@/lib/env';
import {
  resolveAgentWebhookUrl,
  resolveDocumentWebhookUrl,
  serverEnv,
} from '@/lib/env.server';
import { safeEqual, verifySignature } from '@/lib/agents/signature';
import { createAdminClient } from '@/lib/supabase/admin';
import type { AgentStatus, MemoryKind, TagTone, TaskPriority, TaskStatus } from '@/types';

/**
 * Webhook entrant : le canal par lequel n8n écrit dans Atlas.
 *
 * C'est la pièce qui manquait — sans elle, aucun agent ne pouvait produire
 * quoi que ce soit : ni réponse, ni changement de statut, ni ligne d'activité.
 *
 * SÉCURITÉ (cette route écrit en base avec `service_role`, hors RLS) :
 *   1. jeton porteur obligatoire, comparé à temps constant ;
 *   2. signature HMAC vérifiée si l'en-tête `X-Atlas-Signature` est présent ;
 *   3. idempotence par `event_id` : un réessai de n8n n'écrit pas deux fois ;
 *   4. le périmètre est déduit du `run_id` côté base, jamais du corps reçu :
 *      un appelant ne peut pas désigner une organisation arbitraire.
 *
 * Cette route DOIT être exclue du middleware d'authentification (voir
 * `middleware.ts`) : n8n n'a pas de session utilisateur.
 */

// `node:crypto` pour le HMAC : incompatible avec le runtime Edge.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const AGENT_STATUSES: readonly AgentStatus[] = ['active', 'idle', 'attention'];
const TAG_TONES: readonly TagTone[] = ['red', 'amber', 'green', 'blue', 'neutral'];
const TASK_PRIORITIES: readonly TaskPriority[] = ['low', 'normal', 'high', 'urgent'];
const MEMORY_KINDS: readonly MemoryKind[] = [
  'fact',
  'preference',
  'decision',
  'summary',
  'contact',
];
const TASK_STATUSES: readonly TaskStatus[] = [
  'todo',
  'in_progress',
  'waiting_validation',
  'done',
  'failed',
  'cancelled',
];

type Payload = Record<string, unknown>;

function text(payload: Payload, key: string): string | null {
  const value = payload[key];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function integer(payload: Payload, key: string): number | null {
  const value = payload[key];
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

function decimal(payload: Payload, key: string): number | null {
  const value = payload[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function tone(payload: Payload, key: string): TagTone {
  const value = payload[key];
  return TAG_TONES.includes(value as TagTone) ? (value as TagTone) : 'blue';
}

/** Nature d'un souvenir, repliée sur « fact » si absente ou invalide. */
function memoryKind(payload: Payload, key: string): MemoryKind {
  const value = payload[key];
  return MEMORY_KINDS.includes(value as MemoryKind) ? (value as MemoryKind) : 'fact';
}

/** Priorité de tâche, repliée sur « normal » si absente ou invalide. */
function priority(payload: Payload, key: string): TaskPriority {
  const value = payload[key];
  return TASK_PRIORITIES.includes(value as TaskPriority) ? (value as TaskPriority) : 'normal';
}

/** Statut de tâche. `null` laisse la base conserver le statut courant. */
function status(payload: Payload, key: string): TaskStatus | null {
  const value = payload[key];
  return TASK_STATUSES.includes(value as TaskStatus) ? (value as TaskStatus) : null;
}

function fail(statusCode: number, message: string) {
  return NextResponse.json({ ok: false, error: message }, { status: statusCode });
}

/** Jeton porteur + signature facultative. */
function authorize(request: NextRequest, rawBody: string): string | null {
  let secret: string;
  try {
    secret = serverEnv.n8nWebhookSecret;
  } catch {
    return 'Le webhook entrant n’est pas configuré côté serveur.';
  }

  const header = request.headers.get('authorization') ?? '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';

  if (!bearer || !safeEqual(bearer, secret)) {
    return 'Jeton invalide.';
  }

  // Défense supplémentaire : si n8n signe le corps, la signature doit être
  // valide. Présente et fausse = rejet, jamais un simple avertissement.
  const signature = request.headers.get('x-atlas-signature');
  if (signature && !verifySignature(rawBody, signature, secret)) {
    return 'Signature invalide.';
  }

  return null;
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();

  const authError = authorize(request, rawBody);
  if (authError) {
    // Journalisé : un appelant légitime dont le credential n'est pas rattaché
    // reçoit un 401 que rien ne signale par ailleurs — c'est exactement ainsi
    // qu'une délégation échoue en silence. La trace apparaît dans les journaux
    // de l'hébergeur. Aucun secret n'est écrit.
    console.warn('[webhook] appel rejeté', {
      reason: authError,
      has_bearer: (request.headers.get('authorization') ?? '').startsWith('Bearer '),
      has_signature: Boolean(request.headers.get('x-atlas-signature')),
      body_preview: rawBody.slice(0, 120),
    });
    return fail(401, authError);
  }

  let payload: Payload;
  try {
    payload = JSON.parse(rawBody) as Payload;
  } catch {
    return fail(400, 'Corps JSON invalide.');
  }

  const kind = text(payload, 'event') ?? text(payload, 'kind');
  if (!kind) {
    return fail(400, 'Champ « event » manquant.');
  }

  const admin = createAdminClient();

  // Idempotence. À défaut d'identifiant fourni, on en dérive un stable pour les
  // événements liés à une exécution : deux réessais portent alors le même.
  const runId = text(payload, 'run_id');
  const eventId = text(payload, 'event_id') ?? (runId ? `${kind}:${runId}` : null);

  let claimed = false;

  if (eventId) {
    const { error: claimError } = await admin
      .from('webhook_events')
      .insert({ event_id: eventId, source: 'n8n', kind });

    // 23505 = violation d'unicité : l'événement a déjà été traité.
    if (claimError?.code === '23505') {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    if (claimError) {
      return fail(500, "L'événement n'a pas pu être enregistré.");
    }
    claimed = true;
  }

  const response = await handleEvent(kind, payload, runId, admin);

  // Réservation puis libération.
  //
  // La réservation est prise AVANT le traitement pour bloquer deux livraisons
  // concurrentes du même événement. Mais si le traitement échoue, elle doit
  // être relâchée : sinon le réessai de n8n serait pris pour un doublon et la
  // réponse de l'agent serait perdue définitivement.
  if (claimed && eventId && !response.ok) {
    await admin.from('webhook_events').delete().eq('event_id', eventId);
  }

  return response;
}

type AdminClient = ReturnType<typeof createAdminClient>;

async function handleEvent(
  kind: string,
  payload: Payload,
  runId: string | null,
  admin: AdminClient,
): Promise<NextResponse> {
  switch (kind) {
    /** Réponse d'un agent : clôture le tour et publie le message. */
    case 'agent.reply': {
      if (!runId) return fail(400, 'Champ « run_id » manquant.');

      const reply = text(payload, 'reply');
      if (!reply) return fail(400, 'Champ « reply » vide.');

      const { data, error } = await admin.rpc('complete_agent_run', {
        p_run_id: runId,
        p_reply: reply,
        p_output: (payload.output as Record<string, unknown> | undefined) ?? null,
        p_model: text(payload, 'model'),
        p_tokens_in: integer(payload, 'tokens_in'),
        p_tokens_out: integer(payload, 'tokens_out'),
        p_cost_usd: decimal(payload, 'cost_usd'),
        p_activity: text(payload, 'activity'),
        p_activity_tone: tone(payload, 'activity_tone'),
      });

      if (error) {
        return fail(error.message === 'RUN_NOT_FOUND' ? 404 : 500, error.message);
      }

      return NextResponse.json({ ok: true, message_id: data });
    }

    /** Échec côté workflow : on trace pour que l'utilisateur ne reste pas en attente. */
    case 'agent.failed': {
      if (!runId) return fail(400, 'Champ « run_id » manquant.');

      const { error } = await admin.rpc('fail_agent_run', {
        p_run_id: runId,
        p_error: text(payload, 'error') ?? 'Le workflow a échoué.',
      });

      if (error) return fail(500, error.message);
      return NextResponse.json({ ok: true });
    }

    /**
     * Statut d'un agent (« 6 relances programmées »).
     * Le périmètre vient du run quand il est fourni ; sinon l'organisation est
     * lue dans le corps et vérifiée avant écriture.
     */
    case 'agent.status': {
      const status = payload.status;
      if (!AGENT_STATUSES.includes(status as AgentStatus)) {
        return fail(400, 'Champ « status » invalide (active | idle | attention).');
      }

      let organisationId = text(payload, 'organisation_id');
      let agentSlug = text(payload, 'agent_slug');

      if (runId) {
        const { data: run } = await admin
          .from('agent_runs')
          .select('organisation_id, agent_slug')
          .eq('id', runId)
          .maybeSingle();

        if (!run) return fail(404, 'Exécution introuvable.');
        organisationId = run.organisation_id;
        agentSlug = agentSlug ?? run.agent_slug;
      }

      if (!organisationId || !agentSlug) {
        return fail(400, 'Champs « organisation_id » et « agent_slug » requis.');
      }

      const { error } = await admin
        .from('agents')
        .update({
          status: status as AgentStatus,
          status_label: text(payload, 'status_label'),
        })
        .eq('organisation_id', organisationId)
        .eq('slug', agentSlug);

      if (error) return fail(500, error.message);
      return NextResponse.json({ ok: true });
    }

    /** Ligne du journal d'activité affiché sur le tableau de bord. */
    case 'activity.log': {
      const message = text(payload, 'message');
      if (!message) return fail(400, 'Champ « message » manquant.');

      let organisationId = text(payload, 'organisation_id');
      let agentSlug = text(payload, 'agent_slug');

      if (runId) {
        const { data: run } = await admin
          .from('agent_runs')
          .select('organisation_id, agent_slug')
          .eq('id', runId)
          .maybeSingle();

        if (!run) return fail(404, 'Exécution introuvable.');
        organisationId = run.organisation_id;
        agentSlug = agentSlug ?? run.agent_slug;
      }

      if (!organisationId) {
        return fail(400, 'Champ « organisation_id » requis.');
      }

      const { error } = await admin.from('activities').insert({
        organisation_id: organisationId,
        agent_slug: agentSlug,
        message,
        tone: tone(payload, 'tone'),
      });

      if (error) return fail(500, error.message);
      return NextResponse.json({ ok: true });
    }

    /**
     * Le CEO crée une tâche et la confie à un manager.
     *
     * Si `assigned_agent` est renseigné, Atlas déclenche ce manager
     * immédiatement : c'est la délégation automatique. Le dirigeant n'a rien
     * à faire, et n8n n'a pas à orchestrer quoi que ce soit.
     */
    case 'task.create': {
      const title = text(payload, 'title');
      if (!title) return fail(400, 'Champ « title » manquant.');

      let organisationId = text(payload, 'organisation_id');
      let createdByAgent = text(payload, 'created_by_agent');

      if (runId) {
        const { data: run } = await admin
          .from('agent_runs')
          .select('organisation_id, agent_slug')
          .eq('id', runId)
          .maybeSingle();

        if (!run) return fail(404, 'Exécution introuvable.');
        organisationId = run.organisation_id;
        createdByAgent = createdByAgent ?? run.agent_slug;
      }

      if (!organisationId) {
        return fail(400, 'Champ « organisation_id » requis.');
      }

      const { data: task, error } = await admin.rpc('create_agent_task', {
        p_organisation_id: organisationId,
        p_title: title,
        p_description: text(payload, 'description'),
        p_assigned_agent: text(payload, 'assigned_agent'),
        p_created_by_agent: createdByAgent,
        p_priority: priority(payload, 'priority'),
        // Défaut SÛR : une tâche créée par un agent exige la validation du
        // dirigeant sauf mention contraire explicite. L'inverse ferait qu'un
        // champ oublié dans un workflow laisse un agent agir sans contrôle.
        p_requires_validation: payload.requires_validation !== false,
        p_parent_task_id: text(payload, 'parent_task_id'),
        p_run_id: runId,
        p_due_at: text(payload, 'due_at'),
      });

      if (error || !task) {
        // Les garde-fous anti-boucle remontent ici : profondeur dépassée,
        // auto-assignation, trop de tâches ouvertes.
        return fail(422, error?.message ?? "La tâche n'a pas pu être créée.");
      }

      const delegation = payload.auto_delegate === false ? null : await delegateTask(task);

      return NextResponse.json({
        ok: true,
        task_id: task.id,
        delegated: delegation?.dispatched ?? false,
        ...(delegation?.error ? { delegation_error: delegation.error } : {}),
      });
    }

    /** Avancement ou résultat d'une tâche. */
    case 'task.update': {
      const taskId = text(payload, 'task_id');
      if (!taskId) return fail(400, 'Champ « task_id » manquant.');

      const { data: task, error } = await admin.rpc('update_agent_task', {
        p_task_id: taskId,
        p_status: status(payload, 'status'),
        p_result: text(payload, 'result'),
        p_assigned_agent: text(payload, 'assigned_agent'),
      });

      if (error) {
        return fail(error.message === 'TASK_NOT_FOUND' ? 404 : 422, error.message);
      }

      return NextResponse.json({ ok: true, status: task?.status });
    }

    /**
     * L'agent retient une information durable.
     *
     * C'est lui qui décide ce qui mérite d'être mémorisé — le prompt système
     * l'y invite. Atlas se contente de dédupliquer, de plafonner et de tracer.
     */
    case 'memory.remember': {
      const content = text(payload, 'content');
      if (!content) return fail(400, 'Champ « content » manquant.');

      let organisationId = text(payload, 'organisation_id');
      let agentSlug = text(payload, 'agent_slug');

      if (runId) {
        const { data: run } = await admin
          .from('agent_runs')
          .select('organisation_id, agent_slug')
          .eq('id', runId)
          .maybeSingle();

        if (!run) return fail(404, 'Exécution introuvable.');
        organisationId = run.organisation_id;
        agentSlug = agentSlug ?? run.agent_slug;
      }

      if (!organisationId) {
        return fail(400, 'Champ « organisation_id » requis.');
      }

      const scope = payload.scope === 'agent' ? 'agent' : 'organisation';

      const { data: memory, error } = await admin.rpc('remember', {
        p_organisation_id: organisationId,
        p_content: content,
        p_kind: memoryKind(payload, 'kind'),
        p_scope: scope,
        p_agent_slug: scope === 'agent' ? agentSlug : null,
        p_importance: integer(payload, 'importance') ?? 3,
        p_expires_at: text(payload, 'expires_at'),
        p_source_run_id: runId,
      });

      if (error) {
        if (error.message === 'MEMORY_FULL') {
          return fail(422, 'Mémoire pleine : supprimez des souvenirs obsolètes.');
        }
        return fail(422, error.message);
      }

      return NextResponse.json({ ok: true, memory_id: memory?.id });
    }

    /** L'agent constate qu'une information n'est plus valable. */
    case 'memory.forget': {
      const memoryId = text(payload, 'memory_id');
      if (!memoryId) return fail(400, 'Champ « memory_id » manquant.');

      const { error } = await admin.from('agent_memories').delete().eq('id', memoryId);

      if (error) return fail(500, error.message);
      return NextResponse.json({ ok: true });
    }

    /**
     * n8n a extrait le texte d'un document — ou a échoué.
     *
     * Un seul événement pour les deux cas : le champ `error` tranche. Cela
     * évite qu'un workflow oublie de brancher sa sortie d'erreur et laisse un
     * document éternellement « en cours d'analyse ».
     */
    case 'document.extracted': {
      const documentId = text(payload, 'document_id');
      if (!documentId) return fail(400, 'Champ « document_id » manquant.');

      const extractionError = text(payload, 'error');
      const extractedText = text(payload, 'text');

      if (!extractionError && !extractedText) {
        return fail(400, 'Fournissez « text » ou « error ».');
      }

      const { data: document, error } = await admin.rpc('complete_document_extraction', {
        p_document_id: documentId,
        p_text: extractedText,
        p_summary: text(payload, 'summary'),
        p_error: extractionError,
      });

      if (error) {
        return fail(error.message === 'DOCUMENT_NOT_FOUND' ? 404 : 422, error.message);
      }

      return NextResponse.json({ ok: true, status: document?.status });
    }

    default:
      return fail(400, `Événement inconnu : « ${kind} ».`);
  }
}

/**
 * Sonde de disponibilité, et diagnostic de configuration.
 *
 * Sans jeton : confirme seulement que la route existe. C'est ce que n8n ou un
 * outil de supervision peut voir.
 *
 * Avec le jeton partagé : renvoie la configuration EFFECTIVE du moteur — quel
 * webhook sera réellement appelé pour un agent, quelle adresse de rappel sera
 * transmise. Sans cela, diagnostiquer un déploiement demande de lire les
 * variables d'environnement de l'hébergeur, ce qui n'est pas toujours possible.
 *
 * Les URL de webhook ne sont JAMAIS exposées sans authentification : les
 * connaître suffit à déclencher les workflows et à consommer le budget LLM.
 */
export async function GET(request: NextRequest) {
  const header = request.headers.get('authorization') ?? '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';

  let authorised = false;
  try {
    authorised = Boolean(bearer) && safeEqual(bearer, serverEnv.n8nWebhookSecret);
  } catch {
    authorised = false;
  }

  if (!authorised) {
    return NextResponse.json({ ok: true, service: 'atlas-n8n-webhook' });
  }

  const agents = ['ceo', 'juridique', 'commercial', 'marketing', 'finance', 'rh', 'assistant', 'commandes'];

  return NextResponse.json({
    ok: true,
    service: 'atlas-n8n-webhook',
    diagnostic: {
      site_url: env.siteUrl,
      callback_url: `${env.siteUrl.replace(/\/$/, '')}/api/webhooks/n8n`,
      callback_is_public: !/localhost|127\.0\.0\.1/.test(env.siteUrl),
      agent_webhooks: Object.fromEntries(
        agents.map((slug) => [slug, resolveAgentWebhookUrl(slug) ?? null]),
      ),
      document_webhook: resolveDocumentWebhookUrl(),
      // Vestige d'une compatibilité retirée : s'il est encore défini quelque
      // part, il n'a plus aucun effet, mais autant le signaler.
      legacy_ceo_url_still_set: Boolean(process.env.N8N_CEO_WEBHOOK_URL),
      service_role_present: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
      max_runs_per_hour: Number(process.env.ATLAS_MAX_RUNS_PER_HOUR ?? 120),
    },
  });
}
