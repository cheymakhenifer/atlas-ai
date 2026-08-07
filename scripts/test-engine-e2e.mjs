#!/usr/bin/env node
/**
 * Test de bout en bout du moteur d'agents.
 *
 * Couvre la chaîne réelle, sur la vraie base :
 *   création d'organisation → installation des 8 agents → exécution d'agent
 *   → webhook entrant n8n → message publié → journal d'activité → idempotence.
 *
 * Crée un utilisateur et une organisation de test, puis les SUPPRIME
 * intégralement à la fin, y compris en cas d'échec.
 *
 * Prérequis dans .env.local :
 *   SUPABASE_SERVICE_ROLE_KEY, N8N_WEBHOOK_SECRET
 * Et l'application démarrée (npm run dev), ou ATLAS_URL vers un déploiement.
 *
 * Usage :
 *   node scripts/test-engine-e2e.mjs
 */

import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';

// --- Configuration ----------------------------------------------------------

function loadEnvFile(path) {
  try {
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, '');
      }
    }
  } catch {
    /* fichier absent : on se rabat sur l'environnement */
  }
}

loadEnvFile('.env.local');

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const WEBHOOK_SECRET = process.env.N8N_WEBHOOK_SECRET;
const ATLAS_URL = (process.env.ATLAS_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');

const missing = Object.entries({
  NEXT_PUBLIC_SUPABASE_URL: SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
  N8N_WEBHOOK_SECRET: WEBHOOK_SECRET,
})
  .filter(([, value]) => !value)
  .map(([name]) => name);

if (missing.length) {
  console.error('\n  Variables manquantes dans .env.local :\n');
  for (const name of missing) console.error(`    - ${name}`);
  console.error('\n  Voir .env.example pour savoir où les récupérer.\n');
  process.exit(2);
}

// --- Petit harnais ----------------------------------------------------------

let passed = 0;
let failed = 0;
let skipped = 0;
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const DIM = '\x1b[2m';
const YELLOW = '\x1b[33m';
const OFF = '\x1b[0m';

function check(label, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  ${GREEN}OK${OFF}    ${label}`);
  } else {
    failed++;
    console.log(`  ${RED}ECHEC${OFF} ${label}${detail ? `\n        ${DIM}${detail}${OFF}` : ''}`);
  }
}

function section(title) {
  console.log(`\n${title}`);
}

/** Section non exécutable : signalée explicitement, jamais comptée en réussite. */
function skip(title, reason) {
  skipped++;
  console.log(`  ${YELLOW}IGNORE${OFF} ${title}\n        ${DIM}${reason}${OFF}`);
}

// --- Clients HTTP -----------------------------------------------------------

function db(path, { method = 'GET', body, key = SERVICE_KEY, prefer } = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function auth(path, { method = 'POST', body, key = SERVICE_KEY } = {}) {
  return fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function webhook(payload, { secret = WEBHOOK_SECRET, sign = true } = {}) {
  const raw = JSON.stringify(payload);
  return fetch(`${ATLAS_URL}/api/webhooks/n8n`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secret}`,
      ...(sign
        ? { 'X-Atlas-Signature': `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}` }
        : {}),
    },
    body: raw,
  });
}

// --- Déroulé ----------------------------------------------------------------

let userId = null;
let organisationId = null;
/** Identifiants d'exécution créés, pour purger aussi les traces de webhook. */
const runIds = [];

async function cleanup() {
  section('NETTOYAGE');

  // `webhook_events` n'est pas rattaché à l'organisation : la cascade ne le
  // purge pas. On supprime explicitement les traces de ce test.
  if (runIds.length) {
    const ids = runIds.flatMap((id) => [
      `agent.reply:${id}`,
      `agent.failed:${id}`,
      `agent.status:${id}`,
      `activity.log:${id}`,
      `task.create:${id}`,
    ]);
    const filter = ids.map((id) => `"${id}"`).join(',');
    const res = await db(`webhook_events?event_id=in.(${filter})`, { method: 'DELETE' });
    check('traces de webhook purgées', res.ok, `HTTP ${res.status}`);
  }

  if (organisationId) {
    const res = await db(`organisations?id=eq.${organisationId}`, { method: 'DELETE' });
    check('organisation de test supprimée (cascade)', res.ok, `HTTP ${res.status}`);
  }
  if (userId) {
    const res = await auth(`admin/users/${userId}`, { method: 'DELETE' });
    check('utilisateur de test supprimé', res.ok, `HTTP ${res.status}`);
  }
}

async function main() {
  console.log(`\nAtlas — test de bout en bout du moteur`);
  console.log(`${DIM}  application : ${ATLAS_URL}`);
  console.log(`  base        : ${SUPABASE_URL}${OFF}`);

  // 0. L'application répond-elle ?
  section("0. DISPONIBILITÉ DE L'APPLICATION");
  let probe;
  try {
    probe = await fetch(`${ATLAS_URL}/api/webhooks/n8n`);
  } catch {
    console.error(
      `\n  ${RED}L'application ne répond pas sur ${ATLAS_URL}.${OFF}\n` +
        `  Démarrez-la (npm run dev) ou définissez ATLAS_URL.\n`,
    );
    process.exit(2);
  }
  check('route webhook joignable', probe.ok, `HTTP ${probe.status}`);

  // 1. Utilisateur de test
  section('1. COMPTE DE TEST');
  const email = `atlas-e2e-${Date.now()}@example.test`;
  const password = `Test-${Math.random().toString(36).slice(2)}-Aa1!`;

  const created = await auth('admin/users', {
    body: { email, password, email_confirm: true },
  });
  const createdBody = await created.json();
  userId = createdBody?.id ?? null;
  check('utilisateur créé', Boolean(userId), JSON.stringify(createdBody).slice(0, 200));
  if (!userId) return;

  const signIn = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const session = await signIn.json();
  const userJwt = session?.access_token;
  check('session utilisateur obtenue', Boolean(userJwt));
  if (!userJwt) return;

  // 2. Création d'organisation (migration 0001)
  section("2. CRÉATION D'ORGANISATION");
  const rpc = await fetch(`${SUPABASE_URL}/rest/v1/rpc/create_organisation`, {
    method: 'POST',
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${userJwt}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_name: 'Société de Test Atlas' }),
  });
  organisationId = await rpc.json();
  check(
    'create_organisation renvoie un identifiant',
    rpc.ok && typeof organisationId === 'string',
    `HTTP ${rpc.status} — ${JSON.stringify(organisationId).slice(0, 200)}`,
  );
  if (typeof organisationId !== 'string') {
    organisationId = null;
    return;
  }

  const membership = await (
    await db(`memberships?organisation_id=eq.${organisationId}&select=role,user_id`)
  ).json();
  check(
    'créateur rattaché comme propriétaire',
    membership?.[0]?.role === 'owner' && membership?.[0]?.user_id === userId,
    JSON.stringify(membership).slice(0, 200),
  );

  const agents = await (
    await db(`agents?organisation_id=eq.${organisationId}&select=slug,system_prompt&order=position`)
  ).json();
  check('8 agents installés', agents?.length === 8, `reçu ${agents?.length}`);
  check(
    'les slugs correspondent au catalogue',
    JSON.stringify(agents?.map((a) => a.slug)) ===
      JSON.stringify([
        'ceo',
        'juridique',
        'commercial',
        'marketing',
        'finance',
        'rh',
        'assistant',
        'commandes',
      ]),
    JSON.stringify(agents?.map((a) => a.slug)),
  );
  check(
    'les prompts système sont copiés depuis le catalogue',
    agents?.every((a) => typeof a.system_prompt === 'string' && a.system_prompt.length > 100),
  );

  const welcome = await (
    await db(`activities?organisation_id=eq.${organisationId}&select=message`)
  ).json();
  check("activité d'accueil créée", welcome?.length === 1, JSON.stringify(welcome).slice(0, 150));

  // 3. Exécution d'agent + webhook entrant (migration 0002)
  section('3. EXÉCUTION D’AGENT ET WEBHOOK ENTRANT');
  const runRes = await db('agent_runs', {
    method: 'POST',
    prefer: 'return=representation',
    body: {
      organisation_id: organisationId,
      agent_slug: 'ceo',
      trigger: 'chat',
      status: 'running',
      requested_by: userId,
      input: { message: 'Quelles sont mes priorités ?' },
    },
  });
  const [run] = await runRes.json();
  check('exécution enregistrée', Boolean(run?.id), JSON.stringify(run).slice(0, 200));
  if (!run?.id) return;
  runIds.push(run.id);

  const replyText = 'Trois priorités aujourd’hui : Delta Fret, Atelier Nova, trésorerie.';
  const reply = await webhook({
    event: 'agent.reply',
    run_id: run.id,
    reply: replyText,
    model: 'gpt-4o',
    tokens_in: 1240,
    tokens_out: 310,
    cost_usd: 0.0071,
    activity: 'Le CEO IA a préparé la synthèse du jour.',
    activity_tone: 'blue',
  });
  const replyBody = await reply.json();
  check('webhook accepte agent.reply', reply.ok, `HTTP ${reply.status} — ${JSON.stringify(replyBody)}`);

  const [closedRun] = await (await db(`agent_runs?id=eq.${run.id}&select=*`)).json();
  check('exécution passée à succeeded', closedRun?.status === 'succeeded', closedRun?.status);
  check('modèle enregistré', closedRun?.model === 'gpt-4o');
  check(
    'tokens et coût enregistrés',
    closedRun?.tokens_in === 1240 && Number(closedRun?.cost_usd) === 0.0071,
    `tokens_in=${closedRun?.tokens_in} cost=${closedRun?.cost_usd}`,
  );
  check('date de fin renseignée', Boolean(closedRun?.finished_at));

  const messages = await (
    await db(`chat_messages?organisation_id=eq.${organisationId}&select=role,content,run_id`)
  ).json();
  check('message de l’agent publié', messages?.length === 1, `reçu ${messages?.length}`);
  check('rôle assistant', messages?.[0]?.role === 'assistant');
  check('contenu conforme', messages?.[0]?.content === replyText);
  check('message rattaché à son exécution', messages?.[0]?.run_id === run.id);

  const activities = await (
    await db(`activities?organisation_id=eq.${organisationId}&select=message`)
  ).json();
  check("journal d'activité alimenté", activities?.length === 2, `reçu ${activities?.length}`);

  // 4. Idempotence — le point qui perdait des messages avant correction
  section('4. IDEMPOTENCE (réessai de n8n)');
  const replay = await webhook({
    event: 'agent.reply',
    run_id: run.id,
    reply: 'CONTENU EN DOUBLE QUI NE DOIT JAMAIS APPARAITRE',
  });
  const replayBody = await replay.json();
  check('réessai signalé comme doublon', replayBody?.duplicate === true, JSON.stringify(replayBody));

  const afterReplay = await (
    await db(`chat_messages?organisation_id=eq.${organisationId}&select=content`)
  ).json();
  check('aucun message dupliqué', afterReplay?.length === 1, `reçu ${afterReplay?.length}`);
  check(
    'le contenu original est intact',
    afterReplay?.[0]?.content === replyText,
    afterReplay?.[0]?.content?.slice(0, 60),
  );

  // 5. Échec d'exécution
  section("5. ÉCHEC D'EXÉCUTION");
  const [run2] = await (
    await db('agent_runs', {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        organisation_id: organisationId,
        agent_slug: 'juridique',
        requested_by: userId,
        status: 'running',
      },
    })
  ).json();

  runIds.push(run2.id);

  const failed2 = await webhook({
    event: 'agent.failed',
    run_id: run2.id,
    error: 'Quota OpenAI dépassé.',
  });
  check('webhook accepte agent.failed', failed2.ok, `HTTP ${failed2.status}`);

  const [closed2] = await (await db(`agent_runs?id=eq.${run2.id}&select=status,error`)).json();
  check('exécution passée à failed', closed2?.status === 'failed', closed2?.status);
  check('message d’erreur conservé', closed2?.error === 'Quota OpenAI dépassé.');

  // 6. Statut d'agent
  section("6. STATUT D'AGENT");
  const [run3] = await (
    await db('agent_runs', {
      method: 'POST',
      prefer: 'return=representation',
      body: { organisation_id: organisationId, agent_slug: 'commercial', status: 'running' },
    })
  ).json();

  runIds.push(run3.id);

  const statusRes = await webhook({
    event: 'agent.status',
    run_id: run3.id,
    status: 'active',
    status_label: '6 relances programmées',
  });
  check('webhook accepte agent.status', statusRes.ok, `HTTP ${statusRes.status}`);

  const [commercial] = await (
    await db(
      `agents?organisation_id=eq.${organisationId}&slug=eq.commercial&select=status,status_label`,
    )
  ).json();
  check(
    'statut de l’agent mis à jour',
    commercial?.status === 'active' && commercial?.status_label === '6 relances programmées',
    JSON.stringify(commercial),
  );

  // 7. Cloisonnement multi-tenant
  section('7. CLOISONNEMENT');
  const leak = await fetch(
    `${SUPABASE_URL}/rest/v1/chat_messages?organisation_id=eq.${organisationId}&select=content`,
    { headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` } },
  );
  const leaked = await leak.json();
  check(
    'la clé publique ne voit pas les conversations',
    Array.isArray(leaked) && leaked.length === 0,
    JSON.stringify(leaked).slice(0, 150),
  );

  const forged = await webhook(
    { event: 'agent.reply', run_id: run.id, reply: 'injection' },
    { secret: 'mauvais-secret' },
  );
  check('webhook rejette un mauvais secret', forged.status === 401, `HTTP ${forged.status}`);

  // 8. Tâches et délégation (migration 0004)
  section('8. TÂCHES ET DÉLÉGATION');

  // Le faux workflow n'existe pas ici : la délégation échouera au dispatch,
  // mais la création, les garde-fous et la validation sont bien vérifiés.
  const [runTask] = await (
    await db('agent_runs', {
      method: 'POST',
      prefer: 'return=representation',
      body: { organisation_id: organisationId, agent_slug: 'ceo', status: 'running' },
    })
  ).json();
  runIds.push(runTask.id);

  const taskCreated = await webhook({
    event: 'task.create',
    run_id: runTask.id,
    title: 'Analyser le contrat Delta Fret',
    description: 'Clause de résiliation à vérifier.',
    assigned_agent: 'juridique',
    priority: 'urgent',
    requires_validation: true,
    auto_delegate: false,
  });
  const createdTask = await taskCreated.json();
  check('tâche créée par le CEO', taskCreated.ok && Boolean(createdTask?.task_id), JSON.stringify(createdTask).slice(0, 200));

  const taskId = createdTask?.task_id;
  if (taskId) {
    const [task] = await (await db(`tasks?id=eq.${taskId}&select=*`)).json();
    check('assignée au juridique', task?.assigned_agent === 'juridique', task?.assigned_agent);
    check('créée par le ceo', task?.created_by_agent === 'ceo', task?.created_by_agent);
    check('priorité urgente', task?.priority === 'urgent', task?.priority);
    check('validation requise', task?.requires_validation === true);
    check('profondeur initiale à 0', task?.depth === 0, String(task?.depth));

    // Un agent ne s'auto-valide pas : `done` doit devenir `waiting_validation`.
    const updated = await webhook({
      event: 'task.update',
      event_id: `task-update-${taskId}`,
      task_id: taskId,
      status: 'done',
      result: 'Préavis de 90 jours, résiliation possible avant le 12.',
    });
    const updatedBody = await updated.json();
    check(
      'un agent ne peut pas s’auto-valider (done -> waiting_validation)',
      updatedBody?.status === 'waiting_validation',
      JSON.stringify(updatedBody),
    );

    // Garde-fou : auto-assignation interdite.
    const selfAssign = await webhook({
      event: 'task.create',
      event_id: `self-${Date.now()}`,
      organisation_id: organisationId,
      title: 'Boucle interdite',
      assigned_agent: 'ceo',
      created_by_agent: 'ceo',
      auto_delegate: false,
    });
    check('auto-assignation refusée', selfAssign.status === 422, `HTTP ${selfAssign.status}`);

    // Décision du dirigeant, via sa propre session (RLS + contrôle admin).
    const decide = await fetch(`${SUPABASE_URL}/rest/v1/rpc/decide_task`, {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${userJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_task_id: taskId, p_approve: true }),
    });
    check('le dirigeant peut valider', decide.ok, `HTTP ${decide.status}`);

    const [decided] = await (await db(`tasks?id=eq.${taskId}&select=status,validated_by`)).json();
    check('tâche passée à done', decided?.status === 'done', decided?.status);
    check('validateur enregistré', decided?.validated_by === userId);
  }

  // 9. Mémoire persistante (migration 0006)
  section('9. MÉMOIRE PERSISTANTE');

  const memoryProbe = await db('agent_memories?select=id&limit=1');
  if (memoryProbe.status === 404) {
    skip(
      'mémoire des agents',
      'migration 0006 non appliquée — lancez : npm run db:migrate',
    );
  } else {
    const [runMem] = await (
      await db('agent_runs', {
        method: 'POST',
        prefer: 'return=representation',
        body: { organisation_id: organisationId, agent_slug: 'ceo', status: 'running' },
      })
    ).json();
    runIds.push(runMem.id);

    const fact = 'Delta Fret represente 38 % du chiffre d affaires.';
    const remembered = await webhook({
      event: 'memory.remember',
      event_id: `mem-${Date.now()}`,
      run_id: runMem.id,
      content: fact,
      kind: 'fact',
      scope: 'organisation',
      importance: 5,
    });
    check('webhook accepte memory.remember', remembered.ok, `HTTP ${remembered.status}`);

    const memories = await (
      await db(`agent_memories?organisation_id=eq.${organisationId}&select=*`)
    ).json();
    check('souvenir enregistré', memories?.length === 1, `reçu ${memories?.length}`);
    check('contenu conforme', memories?.[0]?.content === fact);
    check('importance conservée', memories?.[0]?.importance === 5);
    check('portée organisation', memories?.[0]?.scope === 'organisation');

    // Déduplication : la même information, écrite différemment.
    const again = await webhook({
      event: 'memory.remember',
      event_id: `mem-dup-${Date.now()}`,
      run_id: runMem.id,
      content: '  DELTA FRET   represente 38 %   du chiffre d affaires.  ',
      importance: 3,
    });
    check('réapprentissage accepté', again.ok, `HTTP ${again.status}`);

    const afterDup = await (
      await db(`agent_memories?organisation_id=eq.${organisationId}&select=importance`)
    ).json();
    check('aucun doublon (casse et espaces normalisés)', afterDup?.length === 1, `reçu ${afterDup?.length}`);
    check(
      'importance conservée au maximum, jamais abaissée',
      afterDup?.[0]?.importance === 5,
      String(afterDup?.[0]?.importance),
    );

    // recall() : ce que le moteur injecte dans le contexte.
    const recalled = await (
      await fetch(`${SUPABASE_URL}/rest/v1/rpc/recall`, {
        method: 'POST',
        headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_organisation_id: organisationId, p_agent_slug: 'ceo' }),
      })
    ).json();
    check('recall renvoie le souvenir', Array.isArray(recalled) && recalled.length === 1);

    // Le dirigeant peut oublier, via sa propre session (RLS).
    const forgotten = await fetch(
      `${SUPABASE_URL}/rest/v1/agent_memories?id=eq.${memories[0].id}`,
      { method: 'DELETE', headers: { apikey: ANON_KEY, Authorization: `Bearer ${userJwt}` } },
    );
    check('le dirigeant peut oublier un souvenir', forgotten.ok, `HTTP ${forgotten.status}`);

    const remaining = await (
      await db(`agent_memories?organisation_id=eq.${organisationId}&select=id`)
    ).json();
    check('souvenir effectivement supprimé', remaining?.length === 0, `reste ${remaining?.length}`);
  }

  // 10. Consommation
  section('10. CONSOMMATION');
  const usageRuns = await (
    await db(`agent_runs?organisation_id=eq.${organisationId}&select=tokens_in,cost_usd`)
  ).json();
  const totalCost = usageRuns.reduce((sum, r) => sum + Number(r.cost_usd ?? 0), 0);
  check(
    'coûts agrégeables depuis agent_runs',
    Array.isArray(usageRuns) && usageRuns.length > 0 && totalCost > 0,
    `${usageRuns.length} exécutions, total ${totalCost}`,
  );


  // 11. Super-administration (migration 0007)
  section('11. SUPER-ADMINISTRATION');

  const adminProbe = await db('platform_admins?select=user_id&limit=1');
  if (adminProbe.status === 404) {
    skip('super-administration', 'migration 0007 non appliquée — npm run db:migrate');
  } else {
    // Un compte ORDINAIRE ne doit rien voir des autres clients.
    const asUser = (path) =>
      fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        headers: { apikey: ANON_KEY, Authorization: `Bearer ${userJwt}` },
      });

    const isAdminBefore = await (
      await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_platform_admin`, {
        method: 'POST',
        headers: { apikey: ANON_KEY, Authorization: `Bearer ${userJwt}`, 'Content-Type': 'application/json' },
        body: '{}',
      })
    ).json();
    check('un compte ordinaire n’est pas super-admin', isAdminBefore === false, String(isAdminBefore));

    const orgsBefore = await (await asUser('organisations?select=id')).json();
    check(
      'un compte ordinaire ne voit que sa propre organisation',
      Array.isArray(orgsBefore) && orgsBefore.length === 1,
      `${orgsBefore?.length} organisation(s)`,
    );

    const templatesBefore = await asUser('agent_templates?select=slug&limit=1');
    const patchBefore = await fetch(`${SUPABASE_URL}/rest/v1/agent_templates?slug=eq.ceo`, {
      method: 'PATCH',
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${userJwt}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({ system_prompt: 'PIRATAGE' }),
    });
    const patched = await patchBefore.json();
    check(
      'un compte ordinaire ne peut pas modifier les prompts du catalogue',
      !Array.isArray(patched) || patched.length === 0,
      `HTTP ${patchBefore.status} — ${JSON.stringify(patched).slice(0, 120)}`,
    );
    check('le catalogue reste lisible par tous', templatesBefore.ok, `HTTP ${templatesBefore.status}`);

    // Promotion, puis les mêmes contrôles.
    await db('platform_admins', { method: 'POST', body: { user_id: userId, note: 'e2e' } });

    const isAdminAfter = await (
      await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_platform_admin`, {
        method: 'POST',
        headers: { apikey: ANON_KEY, Authorization: `Bearer ${userJwt}`, 'Content-Type': 'application/json' },
        body: '{}',
      })
    ).json();
    check('le compte promu est reconnu super-admin', isAdminAfter === true, String(isAdminAfter));

    const orgsAfter = await (await asUser('organisations?select=id')).json();
    check(
      'le super-admin voit toutes les organisations',
      Array.isArray(orgsAfter) && orgsAfter.length >= 1,
      `${orgsAfter?.length} organisation(s)`,
    );

    const runsAfter = await (await asUser('agent_runs?select=id&limit=5')).json();
    check('le super-admin voit les exécutions', Array.isArray(runsAfter));

    // `agent_templates` est GLOBAL : la suppression de l'organisation de test ne
    // le restaure pas. On capture la valeur d'origine et on la remet en place,
    // sinon le test abîmerait durablement le catalogue de production.
    const [ceoTemplate] = await (await db('agent_templates?slug=eq.ceo&select=description')).json();
    const originalDescription = ceoTemplate?.description ?? null;

    const patchAfter = await fetch(`${SUPABASE_URL}/rest/v1/agent_templates?slug=eq.ceo`, {
      method: 'PATCH',
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${userJwt}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({ description: '__e2e_probe__' }),
    });
    check('le super-admin peut modifier le catalogue', patchAfter.ok, `HTTP ${patchAfter.status}`);

    await db('agent_templates?slug=eq.ceo', {
      method: 'PATCH',
      body: { description: originalDescription },
    });
    const [restored] = await (await db('agent_templates?slug=eq.ceo&select=description')).json();
    check(
      'catalogue restauré à l’identique après le test',
      restored?.description === originalDescription,
      String(restored?.description).slice(0, 60),
    );

    // Journal d'audit
    await db('admin_audit_log', {
      method: 'POST',
      body: { admin_user_id: userId, organisation_id: organisationId, action: 'e2e_probe' },
    });
    // Filtré sur l'utilisateur de test : sans cela, la requête remonte les
    // traces d'autres sessions et la vérification devient instable.
    const audit = await (
      await asUser(`admin_audit_log?admin_user_id=eq.${userId}&select=action`)
    ).json();
    check(
      'le journal d’audit est alimenté et lisible',
      Array.isArray(audit) && audit.some((row) => row.action === 'e2e_probe'),
      JSON.stringify(audit).slice(0, 120),
    );

    // Rétrogradation : l'accès doit disparaître immédiatement.
    await db(`platform_admins?user_id=eq.${userId}`, { method: 'DELETE' });
    const orgsRevoked = await (await asUser('organisations?select=id')).json();
    check(
      'la rétrogradation retire l’accès immédiatement',
      Array.isArray(orgsRevoked) && orgsRevoked.length === 1,
      `${orgsRevoked?.length} organisation(s)`,
    );
  }


  // 12. Documents (migration 0009)
  section('12. DOCUMENTS');

  const docProbe = await db('documents?select=id&limit=1');
  if (docProbe.status === 404) {
    skip('documents', 'migration 0009 non appliquée — npm run db:migrate');
  } else {
    const storagePath = `${organisationId}/${crypto.randomUUID()}-contrat-test.txt`;
    const fileBody = 'Contrat Delta Fret. Preavis de resiliation : 90 jours.';

    const upload = await fetch(
      `${SUPABASE_URL}/storage/v1/object/documents/${storagePath}`,
      {
        method: 'POST',
        headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'text/plain' },
        body: fileBody,
      },
    );
    check('fichier stocké dans le bucket privé', upload.ok, `HTTP ${upload.status}`);

    const [document] = await (
      await db('documents', {
        method: 'POST',
        prefer: 'return=representation',
        body: {
          organisation_id: organisationId,
          name: 'contrat-test.txt',
          mime_type: 'text/plain',
          size_bytes: fileBody.length,
          storage_path: storagePath,
          uploaded_by: userId,
        },
      })
    ).json();
    check('document enregistré', Boolean(document?.id), JSON.stringify(document).slice(0, 150));

    if (document?.id) {
      // Le bucket doit être PRIVÉ : l'URL publique ne doit rien servir.
      const publicTry = await fetch(`${SUPABASE_URL}/storage/v1/object/public/documents/${storagePath}`);
      check('le bucket n’est pas public', !publicTry.ok, `HTTP ${publicTry.status}`);

      // Extraction réussie
      const extracted = await webhook({
        event: 'document.extracted',
        event_id: `doc-${document.id}`,
        document_id: document.id,
        text: fileBody,
        summary: 'Contrat de transport, préavis 90 jours.',
      });
      check('webhook accepte document.extracted', extracted.ok, `HTTP ${extracted.status}`);

      const [ready] = await (await db(`documents?id=eq.${document.id}&select=*`)).json();
      check('document exploitable', ready?.status === 'ready', ready?.status);
      check('texte conservé', ready?.extracted_text === fileBody);
      check('résumé conservé', Boolean(ready?.summary));

      // Échec d'extraction sur un second document
      const [doc2] = await (
        await db('documents', {
          method: 'POST',
          prefer: 'return=representation',
          body: {
            organisation_id: organisationId,
            name: 'illisible.pdf',
            mime_type: 'application/pdf',
            storage_path: `${organisationId}/${crypto.randomUUID()}-illisible.pdf`,
          },
        })
      ).json();

      const failedDoc = await webhook({
        event: 'document.extracted',
        event_id: `doc-fail-${doc2.id}`,
        document_id: doc2.id,
        error: 'PDF protégé par mot de passe.',
      });
      check('échec d’extraction accepté', failedDoc.ok, `HTTP ${failedDoc.status}`);

      const [failedRow] = await (await db(`documents?id=eq.${doc2.id}&select=status,extraction_error`)).json();
      check('document marqué en échec', failedRow?.status === 'failed', failedRow?.status);
      check('cause conservée', failedRow?.extraction_error === 'PDF protégé par mot de passe.');

      // Cloisonnement : une autre organisation ne doit pas voir ce document.
      const leak = await fetch(`${SUPABASE_URL}/rest/v1/documents?select=name`, {
        headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
      });
      const leaked = await leak.json();
      check(
        'la clé publique ne voit aucun document',
        Array.isArray(leaked) && leaked.length === 0,
        JSON.stringify(leaked).slice(0, 100),
      );

      await db(`documents?organisation_id=eq.${organisationId}`, { method: 'DELETE' });
      await fetch(`${SUPABASE_URL}/storage/v1/object/documents/${storagePath}`, {
        method: 'DELETE',
        headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
      });
    }
  }

}

try {
  await main();
} catch (error) {
  failed++;
  console.error(`\n  ${RED}Exception :${OFF} ${error?.message ?? error}`);
} finally {
  await cleanup();
  console.log(`\n${'—'.repeat(52)}`);
  console.log(
    `  Réussis : ${passed}    Échoués : ${failed}` +
      (skipped ? `    Ignorés : ${skipped}` : '') +
      '\n',
  );
  process.exit(failed === 0 ? 0 : 1);
}
