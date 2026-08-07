import 'server-only';

import { env } from '@/lib/env';
import { resolveAgentWebhookUrl, serverEnv } from '@/lib/env.server';
import { signPayload } from '@/lib/agents/signature';
import { createAdminClient } from '@/lib/supabase/admin';
import type { AgentRunTrigger, ChatMessageRow, TagTone } from '@/types';

/**
 * Moteur d'agents.
 *
 * Atlas ne calcule pas la réponse : il compose le contexte, trace l'exécution
 * et délègue à n8n. Deux modes sont acceptés, et le même appel gère les deux :
 *
 *   - SYNCHRONE  : n8n répond `{ "reply": "..." }` dans la réponse HTTP.
 *                  Atlas clôture le tour immédiatement. C'est le mode des
 *                  workflows « Respond to Webhook », et celui qui fonctionne en
 *                  développement local sans tunnel.
 *   - ASYNCHRONE : n8n accuse réception (202) puis rappelle
 *                  `/api/webhooks/n8n` une fois le travail terminé. Seul mode
 *                  viable pour des workflows longs en production.
 *
 * Cette double compatibilité est délibérée : elle permet de basculer
 * progressivement sans casser les workflows existants.
 */

/** Nombre de messages d'historique transmis à l'agent. */
const HISTORY_LIMIT = 20;

/**
 * Nombre de souvenirs injectés dans le contexte.
 *
 * Plafonné volontairement : la mémoire est facturée en tokens à CHAQUE appel.
 * Trente souvenirs bien choisis valent mieux que deux cents qui noient le
 * signal et triplent le coût.
 */
const MEMORY_LIMIT = 30;

/**
 * Budget de caractères pour les documents injectés.
 *
 * V1 sans découpage sémantique : on envoie le texte intégral des documents les
 * plus récents jusqu'à ce plafond. Environ 15 000 caractères représentent
 * quelques milliers de tokens — largement de quoi couvrir un contrat ou un
 * devis, sans faire dériver le coût de chaque message. Au-delà, le RAG devient
 * nécessaire : c'est un chantier V2.
 */
const DOCUMENT_CHAR_BUDGET = 15_000;

/** Au-delà, on considère que n8n ne répondra pas dans cette requête. */
const DISPATCH_TIMEOUT_MS = 15_000;

/** Longueur maximale d'un message utilisateur. */
export const MAX_MESSAGE_LENGTH = 4000;

/**
 * Plafond d'exécutions par organisation et par heure.
 *
 * Garde-fou de coût, pas de performance. Chaque tour d'agent est un appel LLM
 * facturé : sans plafond, une boucle de workflow ou un client très actif peut
 * transformer une facture mensuelle en facture horaire. Le seuil est
 * volontairement généreux — il doit gêner l'emballement, pas l'usage normal.
 *
 * Réglable par organisation plus tard, quand il y aura des plans tarifaires.
 */
const MAX_RUNS_PER_HOUR = Number(process.env.ATLAS_MAX_RUNS_PER_HOUR ?? 120);

export interface DispatchInput {
  organisationId: string;
  agentSlug: string;
  message: string;
  /** Utilisateur à l'origine du tour. Null si déclenché par le système. */
  requestedBy: string | null;
  trigger?: AgentRunTrigger;
  /**
   * Message déjà enregistré correspondant à `message`, à exclure de
   * l'historique.
   *
   * L'appelant écrit le message de l'utilisateur en base AVANT de déclencher le
   * moteur. Sans cette exclusion, le message courant part deux fois vers n8n :
   * une fois dans `history`, une fois dans `message`. L'agent voit alors la
   * question en double, ce qui dégrade sa réponse et gonfle les tokens.
   */
  excludeMessageId?: string;
  /**
   * Tâche à l'origine de ce tour (délégation).
   *
   * Quand elle est renseignée, la réponse de l'agent n'est pas un message de
   * conversation mais le RÉSULTAT de la tâche : c'est ce qui permet au
   * dirigeant de ne parler qu'au CEO pendant que les managers travaillent.
   */
  task?: {
    id: string;
    title: string;
    description: string | null;
    priority: string;
    due_at: string | null;
  };
}

export interface DispatchResult {
  runId: string | null;
  /** Réponse obtenue immédiatement (mode synchrone). */
  reply?: string;
  error?: string;
}

interface N8nImmediateResponse {
  reply?: unknown;
  /** Échec signalé dans la réponse synchrone, sans passer par le rappel. */
  error?: unknown;
  output?: unknown;
  model?: unknown;
  tokens_in?: unknown;
  tokens_out?: unknown;
  cost_usd?: unknown;
  activity?: unknown;
  activity_tone?: unknown;
}

const TAG_TONES: readonly TagTone[] = ['red', 'amber', 'green', 'blue', 'neutral'];

function asText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asTone(value: unknown): TagTone {
  return TAG_TONES.includes(value as TagTone) ? (value as TagTone) : 'blue';
}

/**
 * Déclenche un tour d'agent.
 *
 * Ne lève jamais : toute erreur est renvoyée dans `error` et tracée dans le
 * registre. Un agent qui échoue ne doit pas casser la page de l'utilisateur.
 */
export async function dispatchAgentTurn(input: DispatchInput): Promise<DispatchResult> {
  const {
    organisationId,
    agentSlug,
    message,
    requestedBy,
    trigger = 'chat',
    excludeMessageId,
    task,
  } = input;

  const webhookUrl = resolveAgentWebhookUrl(agentSlug);
  if (!webhookUrl) {
    return {
      runId: null,
      error: `Aucun workflow n8n n'est configuré pour l'agent « ${agentSlug} ».`,
    };
  }

  const admin = createAdminClient();

  // 1. Contexte : l'agent (nom, prompt système), l'organisation, et ce que
  //    l'agent sait déjà de cette entreprise.
  const [{ data: agent }, { data: organisation }, { data: memories }, { data: documentRows }] =
    await Promise.all([
      admin
        .from('agents')
        .select('slug, name, description, system_prompt')
        .eq('organisation_id', organisationId)
        .eq('slug', agentSlug)
        .maybeSingle(),
      admin.from('organisations').select('id, name, slug').eq('id', organisationId).maybeSingle(),
      admin.rpc('recall', {
        p_organisation_id: organisationId,
        p_agent_slug: agentSlug,
        p_limit: MEMORY_LIMIT,
      }),
      admin
        .from('documents')
        .select('id, name, summary, extracted_text')
        .eq('organisation_id', organisationId)
        .eq('status', 'ready')
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

  if (!agent || !organisation) {
    return { runId: null, error: "Cet agent n'est pas installé pour votre organisation." };
  }

  // 2. Historique de la conversation, pour que l'agent ait de la suite dans
  //    les idées. Trié à l'envers puis remis à l'endroit : on veut les N plus
  //    RÉCENTS, pas les N premiers.
  let history: Array<Pick<ChatMessageRow, 'role' | 'content' | 'created_at'>> = [];
  if (requestedBy) {
    let query = admin
      .from('chat_messages')
      .select('role, content, created_at')
      .eq('organisation_id', organisationId)
      .eq('user_id', requestedBy)
      .eq('agent_slug', agentSlug);

    // Le message courant est déjà en base : il part dans `message`, pas dans
    // l'historique, sinon l'agent le reçoit deux fois.
    if (excludeMessageId) {
      query = query.neq('id', excludeMessageId);
    }

    const { data } = await query.order('created_at', { ascending: false }).limit(HISTORY_LIMIT);

    history = (data ?? []).reverse();
  }

  // 3. Documents, dans la limite du budget de caractères. Les plus récents
  //    d'abord ; ceux qui ne tiennent pas sont annoncés par leur seul titre,
  //    pour que l'agent sache qu'ils existent et puisse les demander.
  const documents: Array<{ id: string; name: string; content: string | null }> = [];
  let documentBudget = DOCUMENT_CHAR_BUDGET;

  for (const document of documentRows ?? []) {
    const body = document.extracted_text ?? document.summary ?? '';

    if (body.length <= documentBudget) {
      documents.push({ id: document.id, name: document.name, content: body || null });
      documentBudget -= body.length;
    } else {
      documents.push({ id: document.id, name: document.name, content: null });
    }
  }

  // 4. Plafond horaire.
  //
  //    Contrôlé ici plutôt qu'en base : le moteur est le SEUL chemin de création
  //    d'exécutions (les autres écritures sont interdites par la RLS), donc la
  //    couverture est complète. Deux requêtes simultanées pourraient franchir le
  //    seuil de un ou deux — sans conséquence pour un garde-fou de coût.
  const runWindowStart = new Date(Date.now() - 3_600_000).toISOString();
  const { count: recentRuns } = await admin
    .from('agent_runs')
    .select('id', { count: 'exact', head: true })
    .eq('organisation_id', organisationId)
    .gte('created_at', runWindowStart);

  if ((recentRuns ?? 0) >= MAX_RUNS_PER_HOUR) {
    return {
      runId: null,
      error:
        'Limite d’activité atteinte pour cette heure. Vos agents reprendront ' +
        'automatiquement. Contactez-nous si vous avez besoin d’un plafond plus élevé.',
    };
  }

  // 5. Enregistrement de l'exécution AVANT l'appel : si n8n échoue, la trace
  //    existe déjà et l'erreur est consultable.
  const { data: run, error: runError } = await admin
    .from('agent_runs')
    .insert({
      organisation_id: organisationId,
      agent_slug: agentSlug,
      trigger,
      status: 'running',
      requested_by: requestedBy,
      input: {
        message,
        history_size: history.length,
        memory_size: (memories ?? []).length,
        document_count: documents.length,
        task_id: task?.id ?? null,
      },
      started_at: new Date().toISOString(),
    })
    .select('id')
    .single();

  if (runError || !run) {
    return { runId: null, error: "L'exécution n'a pas pu être enregistrée." };
  }

  // 6. Appel de n8n.
  const payload = {
    event: 'agent.turn',
    run_id: run.id,
    trigger,
    organisation: {
      id: organisation.id,
      name: organisation.name,
      slug: organisation.slug,
    },
    agent: {
      slug: agent.slug,
      name: agent.name,
      description: agent.description,
      system_prompt: agent.system_prompt ?? '',
    },
    user: { id: requestedBy },
    message,
    history,
    // Ce que l'agent sait de l'entreprise, du plus structurant au plus récent.
    // À placer dans le prompt système côté n8n, pas dans le fil de messages.
    memory: (memories ?? []).map((memory) => ({
      kind: memory.kind,
      content: memory.content,
      importance: memory.importance,
    })),
    // Présent uniquement pour une délégation : l'agent sait qu'il exécute une
    // tâche et non qu'il répond à une conversation.
    task: task ?? null,
    // `content` à null signifie « ce document existe mais dépasse le budget » :
    // l'agent peut le mentionner et demander qu'on le lui fournisse.
    documents,
    // n8n rappelle cette adresse en mode asynchrone. Le secret n'est pas
    // transmis : n8n le détient de son côté.
    callback_url: `${env.siteUrl.replace(/\/$/, '')}/api/webhooks/n8n`,
    sent_at: new Date().toISOString(),
  };

  const rawBody = JSON.stringify(payload);

  let response: Response;
  try {
    response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Atlas-Signature': signPayload(rawBody, serverEnv.n8nWebhookSecret),
        'X-Atlas-Run-Id': run.id,
      },
      body: rawBody,
      signal: AbortSignal.timeout(DISPATCH_TIMEOUT_MS),
    });
  } catch (error) {
    const reason =
      error instanceof Error && error.name === 'TimeoutError'
        ? "Le workflow n8n n'a pas répondu dans le délai imparti."
        : "Le workflow n8n est injoignable.";

    await admin.rpc('fail_agent_run', { p_run_id: run.id, p_error: reason });
    if (task) {
      await admin.rpc('update_agent_task', { p_task_id: task.id, p_status: 'failed', p_result: reason });
    }
    return { runId: run.id, error: reason };
  }

  if (!response.ok) {
    const reason = `Le workflow n8n a répondu ${response.status}.`;
    await admin.rpc('fail_agent_run', { p_run_id: run.id, p_error: reason });
    if (task) {
      await admin.rpc('update_agent_task', { p_task_id: task.id, p_status: 'failed', p_result: reason });
    }
    return { runId: run.id, error: reason };
  }

  // 7. Mode synchrone : la réponse est déjà là, on clôture.
  //    Mode asynchrone : corps vide ou sans `reply`, on laisse le tour ouvert.
  let immediate: N8nImmediateResponse | null = null;
  try {
    const text = await response.text();
    immediate = text ? (JSON.parse(text) as N8nImmediateResponse) : null;
  } catch {
    // Corps non-JSON : traité comme un simple accusé de réception.
    immediate = null;
  }

  // Échec annoncé dans la réponse elle-même.
  //
  // Indispensable en mode synchrone : le workflow ne PEUT pas signaler l'échec
  // par un rappel, puisque `callback_url` pointe sur Atlas — inatteignable
  // depuis n8n Cloud en développement local. Sans ce cas, un workflow en erreur
  // devait choisir entre appeler une adresse injoignable et ne rien dire.
  const immediateError = asText(immediate?.error);
  if (immediateError && !asText(immediate?.reply)) {
    await admin.rpc('fail_agent_run', { p_run_id: run.id, p_error: immediateError });
    if (task) {
      await admin.rpc('update_agent_task', {
        p_task_id: task.id,
        p_status: 'failed',
        p_result: immediateError,
      });
    }
    return { runId: run.id, error: immediateError };
  }

  const reply = asText(immediate?.reply);
  if (!reply) {
    // Mode asynchrone présumé : on attend le rappel. On CONSERVE néanmoins ce
    // que n8n a renvoyé, sinon un workflow qui répond 200 sans `reply` — parce
    // qu'un nœud a échoué, ou qu'aucun « Respond to Webhook » n'est atteint —
    // laisse l'exécution ouverte sans la moindre trace de la cause. C'est
    // exactement le scénario qui a demandé de sonder n8n à la main.
    await admin
      .from('agent_runs')
      .update({
        output: {
          mode: 'asynchrone_presume',
          http_status: response.status,
          body: immediate ?? null,
          note:
            immediate === null
              ? 'n8n a répondu sans corps JSON exploitable'
              : 'réponse reçue mais sans champ « reply »',
        },
      })
      .eq('id', run.id);

    return { runId: run.id };
  }

  // Mêmes champs que l'événement `agent.reply` du webhook : les deux modes
  // doivent honorer le même contrat, sinon `activity` serait silencieusement
  // ignoré en synchrone et le journal d'activité resterait vide.
  const { error: completeError } = await admin.rpc('complete_agent_run', {
    p_run_id: run.id,
    p_reply: reply,
    p_output: (immediate?.output as Record<string, unknown> | undefined) ?? null,
    p_model: asText(immediate?.model),
    p_tokens_in: asNumber(immediate?.tokens_in),
    p_tokens_out: asNumber(immediate?.tokens_out),
    p_cost_usd: asNumber(immediate?.cost_usd),
    p_activity: asText(immediate?.activity),
    p_activity_tone: asTone(immediate?.activity_tone),
  });

  if (completeError) {
    return { runId: run.id, error: "La réponse de l'agent n'a pas pu être enregistrée." };
  }

  // Délégation : la production de l'agent est le résultat de la tâche.
  // `update_agent_task` rétrograde automatiquement `done` en
  // `waiting_validation` si la tâche exige l'accord du dirigeant.
  if (task) {
    await admin.rpc('update_agent_task', {
      p_task_id: task.id,
      p_status: 'done',
      p_result: reply,
    });
  }

  return { runId: run.id, reply };
}
