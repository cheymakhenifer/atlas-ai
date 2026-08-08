/**
 * Exécute le JavaScript des nœuds Code du workflow, hors n8n, contre des
 * réponses OpenAI réalistes. Valide la logique avant tout import.
 */
import { readFileSync } from 'node:fs';

const w = JSON.parse(readFileSync('docs/n8n-atlas-workflow.json', 'utf8'));
const code = (name) => w.nodes.find((n) => n.name === name).parameters.jsCode;

let pass = 0;
let fail = 0;
const check = (label, ok, detail = '') => {
  console.log(`  ${ok ? '\x1b[32mOK\x1b[0m   ' : '\x1b[31mECHEC\x1b[0m'} ${label}${ok || !detail ? '' : `\n        ${detail}`}`);
  ok ? pass++ : fail++;
};

/** Exécute un nœud Code avec un $json donné et un accès aux nœuds amont. */
function runCode(source, json, upstream = {}) {
  const $ = (name) => ({ first: () => ({ json: upstream[name] }) });
  const fn = new Function('$json', '$', `${source}`);
  return fn(json, $)[0].json;
}

// ---------------------------------------------------------------------------
console.log('\nCOMPOSER LE CONTEXTE');

const basePayload = {
  body: {
    run_id: 'r1',
    trigger: 'chat',
    callback_url: 'https://atlas/api/webhooks/n8n',
    organisation: { id: 'o1' },
    agent: { slug: 'ceo', system_prompt: 'Tu es le CEO.' },
    message: 'Analyse le contrat Delta Fret',
    history: [{ role: 'user', content: 'bonjour' }],
    memory: [{ kind: 'fact', content: 'Delta Fret = 38 % du CA.' }],
    documents: [{ name: 'contrat.pdf', content: 'Préavis 90 jours.' }, { name: 'gros.pdf', content: null }],
    task: null,
  },
};

const ceoCtx = runCode(code('Composer le contexte'), basePayload);
check('CEO : sortie JSON demandée', ceoCtx.is_ceo === true);
check('CEO en conversation : délégation autorisée', ceoCtx.allow_delegate === true);
check('CEO : response_format json_object', ceoCtx.openai.response_format?.type === 'json_object');
check('mémoire injectée dans le système', ceoCtx.openai.messages[0].content.includes('38 % du CA'));
check('document avec texte injecté', ceoCtx.openai.messages[0].content.includes('Préavis 90 jours'));
check('document sans texte annoncé par son titre', ceoCtx.openai.messages[0].content.includes('gros.pdf'));
check('historique conservé', ceoCtx.openai.messages.some((m) => m.content === 'bonjour'));
check('message courant en dernier', ceoCtx.openai.messages.at(-1).content === 'Analyse le contrat Delta Fret');

const mgrCtx = runCode(code('Composer le contexte'), {
  body: { ...basePayload.body, agent: { slug: 'juridique', system_prompt: 'Tu es le juridique.' } },
});
check('manager : pas de sortie JSON', mgrCtx.is_ceo === false);
check('manager : pas de response_format', mgrCtx.openai.response_format === undefined);

const cascadeCtx = runCode(code('Composer le contexte'), {
  body: { ...basePayload.body, trigger: 'delegation' },
});
check(
  'CEO déclenché PAR une délégation : JSON quand même analysé',
  cascadeCtx.is_ceo === true,
);
check(
  'CEO déclenché PAR une délégation : délégation INTERDITE (anti-cascade)',
  cascadeCtx.allow_delegate === false,
);

// Régression observée en production : le résultat de la tâche affichait le JSON
// brut parce que la sortie n'était analysée que hors délégation.
const cascadeOut = runCode(
  code('Mettre en forme'),
  {
    model: 'gpt-4o',
    usage: { prompt_tokens: 10, completion_tokens: 5 },
    choices: [{ message: { content: JSON.stringify({ reply: 'Résultat propre.', delegate: { agent: 'juridique', title: 'x' } }) } }],
  },
  { 'Composer le contexte': cascadeCtx },
);
check('CEO en délégation : reply extrait, pas de JSON brut', cascadeOut.reply === 'Résultat propre.');
check('CEO en délégation : delegate ignoré', cascadeOut._delegate === null);

// ---------------------------------------------------------------------------
console.log('\nMETTRE EN FORME');

const upstreamCeo = { 'Composer le contexte': ceoCtx };
const openaiReply = (content) => ({
  model: 'gpt-4o-2024-08-06',
  usage: { prompt_tokens: 500, completion_tokens: 50 },
  choices: [{ message: { content } }],
});

const withDelegate = runCode(
  code('Mettre en forme'),
  openaiReply(
    JSON.stringify({
      reply: 'Je confie cette analyse au Manager Juridique.',
      delegate: {
        agent: 'juridique',
        title: 'Analyser le contrat Delta Fret',
        description: 'Vérifier préavis et pénalités.',
        priority: 'high',
        requires_validation: true,
      },
    }),
  ),
  upstreamCeo,
);
check('délégation extraite', withDelegate._delegate?.agent === 'juridique');
check('reply extrait proprement', withDelegate.reply === 'Je confie cette analyse au Manager Juridique.');
check('coût calculé', withDelegate.cost_usd > 0, `cost=${withDelegate.cost_usd}`);
check('modèle conservé', withDelegate.model === 'gpt-4o-2024-08-06');

const noDelegate = runCode(
  code('Mettre en forme'),
  openaiReply(JSON.stringify({ reply: 'Bonjour, je suis le CEO IA.', delegate: null })),
  upstreamCeo,
);
check('pas de délégation quand delegate est null', noDelegate._delegate === null);
check('reply conservé', noDelegate.reply === 'Bonjour, je suis le CEO IA.');

const badAgent = runCode(
  code('Mettre en forme'),
  openaiReply(JSON.stringify({ reply: 'ok', delegate: { agent: 'comptabilite', title: 'x' } })),
  upstreamCeo,
);
check('agent inconnu rejeté', badAgent._delegate === null);

const selfDelegate = runCode(
  code('Mettre en forme'),
  openaiReply(JSON.stringify({ reply: 'ok', delegate: { agent: 'ceo', title: 'x' } })),
  upstreamCeo,
);
check('auto-délégation du CEO rejetée', selfDelegate._delegate === null);

const noTitle = runCode(
  code('Mettre en forme'),
  openaiReply(JSON.stringify({ reply: 'ok', delegate: { agent: 'juridique', title: '  ' } })),
  upstreamCeo,
);
check('délégation sans titre rejetée', noTitle._delegate === null);

const plainText = runCode(code('Mettre en forme'), openaiReply('Bonjour, réponse en texte brut.'), upstreamCeo);
check(
  'sortie non-JSON traitée comme réponse simple (dégradation douce)',
  plainText.reply === 'Bonjour, réponse en texte brut.' && plainText._delegate === null,
);

const mgrOut = runCode(code('Mettre en forme'), openaiReply('Analyse juridique du contrat.'), {
  'Composer le contexte': mgrCtx,
});
check('manager : texte libre préservé', mgrOut.reply === 'Analyse juridique du contrat.');

// ---------------------------------------------------------------------------
console.log('\nPRÉPARER LA DÉLÉGATION');

const prep = runCode(code('Préparer la délégation'), withDelegate);
check('événement task.create', prep.event === 'task.create');
check('agent assigné', prep.assigned_agent === 'juridique');
check('créé par le ceo', prep.created_by_agent === 'ceo');
check('priorité conservée', prep.priority === 'high');
check('validation exigée', prep.requires_validation === true);

const prepDefault = runCode(code('Préparer la délégation'), {
  ...withDelegate,
  _delegate: { agent: 'finance', title: 'Vérifier la trésorerie' },
});
check('validation exigée PAR DÉFAUT quand le champ est absent', prepDefault.requires_validation === true);
check('priorité repliée sur normal', prepDefault.priority === 'normal');

const prepFalse = runCode(code('Préparer la délégation'), {
  ...withDelegate,
  _delegate: { agent: 'finance', title: 'Lire un tableau', requires_validation: false },
});
check('validation levée seulement si explicitement false', prepFalse.requires_validation === false);

console.log(`\n${'—'.repeat(52)}\n  Réussis : ${pass}    Échoués : ${fail}\n`);
process.exit(fail === 0 ? 0 : 1);
