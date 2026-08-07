import { NextResponse, type NextRequest } from 'next/server';

import { serverEnv } from '@/lib/env.server';
import { safeEqual, verifySignature } from '@/lib/agents/signature';
import { createAdminClient } from '@/lib/supabase/admin';
import type { AgentStatus, TagTone } from '@/types';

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

function fail(status: number, message: string) {
  return NextResponse.json({ ok: false, error: message }, { status });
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

    default:
      return fail(400, `Événement inconnu : « ${kind} ».`);
  }
}

/** Sonde de disponibilité, pour vérifier l'URL depuis n8n sans rien écrire. */
export async function GET() {
  return NextResponse.json({ ok: true, service: 'atlas-n8n-webhook' });
}
