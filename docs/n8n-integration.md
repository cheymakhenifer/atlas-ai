# Intégration n8n — contrat d'interface

Atlas est le **plan de contrôle** : il détient les agents, leurs prompts, les
conversations, l'historique et la trace des exécutions.
n8n est le **plan d'exécution** : il appelle le LLM et les outils externes.

Ce document est le contrat entre les deux. Tant qu'il est respecté, chaque côté
peut évoluer indépendamment.

---

## 1. Les deux modes

Atlas accepte les deux, sans configuration.

### Mode synchrone — pour démarrer et pour le développement local

```
Atlas ──POST──► n8n ──► LLM ──► n8n ──200 {"reply": "..."}──► Atlas
```

n8n répond dans la requête HTTP. Atlas enregistre la réponse immédiatement.

**Avantages** : aucun tunnel nécessaire en local, un seul aller-retour.
**Limite** : Atlas abandonne au bout de **15 secondes**. Au-delà, l'exécution est
marquée en échec et l'utilisateur voit un message clair.

### Mode asynchrone — pour la production

```
Atlas ──POST──► n8n ──202──► Atlas   (l'utilisateur récupère la main)
                  │
                  ▼ LLM, outils, plusieurs minutes si besoin
                  │
                  └──POST /api/webhooks/n8n──► Atlas ──► temps réel ──► écran
```

n8n accuse réception immédiatement (corps vide ou sans `reply`), puis rappelle
Atlas. Aucune limite de durée. **Mode obligatoire** dès qu'un workflow dépasse
quelques secondes.

> **En local**, n8n Cloud ne peut pas joindre `http://localhost:3000`. Deux
> options : rester en mode synchrone, ou exposer Atlas via un tunnel
> (`cloudflared tunnel --url http://localhost:3000`) et renseigner
> `NEXT_PUBLIC_SITE_URL` avec l'URL du tunnel.

---

## 2. Atlas → n8n

`POST` vers `N8N_AGENT_WEBHOOK_URL` (ou la surcharge par agent).

### En-têtes

| En-tête | Contenu |
| --- | --- |
| `Content-Type` | `application/json` |
| `X-Atlas-Signature` | `sha256=<HMAC-SHA256 du corps brut, clé = N8N_WEBHOOK_SECRET>` |
| `X-Atlas-Run-Id` | Identifiant de l'exécution, également présent dans le corps |

Vérifier `X-Atlas-Signature` côté n8n est recommandé : c'est ce qui garantit que
l'appel vient bien d'Atlas.

### Corps

```jsonc
{
  "event": "agent.turn",
  "run_id": "3f1c…",              // à renvoyer tel quel
  "trigger": "chat",              // chat | task | delegation | schedule | system
  "organisation": { "id": "…", "name": "Atelier Nova", "slug": "atelier-nova" },
  "agent": {
    "slug": "ceo",
    "name": "CEO IA",
    "description": "…",
    "system_prompt": "Tu es le CEO IA d'Atlas…"   // ← le prompt vient d'Atlas
  },
  "user": { "id": "…" },
  "message": "Quelles sont mes priorités aujourd'hui ?",
  "history": [                    // 20 derniers messages, du plus ancien au plus récent
    { "role": "user", "content": "…", "created_at": "…" },
    { "role": "assistant", "content": "…", "created_at": "…" }
  ],
  "memory": [                     // ce que l'agent sait de l'entreprise
    { "kind": "fact", "content": "Delta Fret = 38 % du CA.", "importance": 5 }
  ],
  "task": null,                   // renseigné pour une délégation
  "callback_url": "https://votre-domaine/api/webhooks/n8n",
  "sent_at": "2026-08-07T09:12:00.000Z"
}
```

**Le prompt système est fourni par Atlas.** Ne le codez pas en dur dans n8n :
il est administrable en base (`agents.system_prompt`, `agent_templates`), ce qui
permet de l'ajuster par client sans redéployer un workflow.

### Réponse attendue de n8n

Mode synchrone :

```json
{
  "reply": "Trois priorités aujourd'hui…",
  "model": "gpt-4o",
  "tokens_in": 1240,
  "tokens_out": 310,
  "cost_usd": 0.0071
}
```

Seul `reply` est obligatoire. Les autres champs alimentent le suivi des coûts.

Mode asynchrone : n'importe quelle réponse `2xx` **sans** champ `reply`.

---

## 3. n8n → Atlas

`POST https://votre-domaine/api/webhooks/n8n`

### En-têtes

| En-tête | Contenu |
| --- | --- |
| `Authorization` | `Bearer <N8N_WEBHOOK_SECRET>` — **obligatoire** |
| `X-Atlas-Signature` | `sha256=<HMAC du corps>` — facultatif, mais **vérifié strictement s'il est présent** |
| `Content-Type` | `application/json` |

### Idempotence

n8n réessaie les appels échoués. Atlas déduplique sur `event_id`, ou à défaut
sur `<event>:<run_id>`. Un doublon renvoie `{"ok": true, "duplicate": true}`
sans rien réécrire.

Si le traitement échoue, la réservation est **relâchée** : un réessai est donc
toujours traité. Aucune réponse d'agent n'est perdue silencieusement.

### Événements

#### `agent.reply` — la réponse de l'agent

```json
{
  "event": "agent.reply",
  "run_id": "3f1c…",
  "reply": "Voici la synthèse…",
  "model": "gpt-4o",
  "tokens_in": 1240,
  "tokens_out": 310,
  "cost_usd": 0.0071,
  "activity": "Le CEO IA a préparé la synthèse hebdomadaire.",
  "activity_tone": "blue"
}
```

Clôture l'exécution, publie le message dans la conversation, et ajoute
éventuellement une ligne au journal d'activité. **Une seule transaction.**

#### `agent.failed` — le workflow a échoué

```json
{ "event": "agent.failed", "run_id": "3f1c…", "error": "Quota OpenAI dépassé." }
```

À brancher sur la sortie d'erreur du workflow. Sans ça, l'utilisateur verrait
« l'agent réfléchit » jusqu'à l'expiration automatique (5 minutes).

#### `agent.status` — état affiché dans la barre latérale

```json
{
  "event": "agent.status",
  "run_id": "3f1c…",
  "status": "active",
  "status_label": "6 relances programmées"
}
```

`status` ∈ `active` | `idle` | `attention`.
Avec `run_id`, l'organisation est déduite côté Atlas. Sinon fournir
`organisation_id` **et** `agent_slug`.

#### `task.create` — le CEO délègue à un manager

C'est l'événement qui fait d'Atlas une équipe plutôt qu'un chatbot.

```json
{
  "event": "task.create",
  "run_id": "3f1c…",
  "title": "Analyser le contrat Delta Fret avant l'échéance",
  "description": "Clause de résiliation à vérifier, échéance dans 5 jours.",
  "assigned_agent": "juridique",
  "priority": "urgent",
  "requires_validation": true,
  "due_at": "2026-08-12T09:00:00Z"
}
```

**Atlas déclenche le manager automatiquement.** n8n n'a rien d'autre à faire :
pas besoin d'appeler un second workflow, pas besoin de connaître l'URL du
Juridique. Réponse : `{ "ok": true, "task_id": "…", "delegated": true }`.

Passer `"auto_delegate": false` pour créer la tâche sans la déclencher.

**`requires_validation` vaut `true` par défaut.** Il faut le mettre
explicitement à `false` pour qu'une tâche se termine sans l'accord du
dirigeant. Ce défaut est délibéré : un champ oublié dans un workflow ne doit
pas laisser un agent agir sans contrôle.

`priority` ∈ `low` | `normal` | `high` | `urgent`.

Le manager reçoit alors un `agent.turn` avec `trigger: "delegation"` et un objet
`task` renseigné. **Sa réponse devient le résultat de la tâche**, pas un message
de conversation — le dirigeant ne parle qu'au CEO.

**Garde-fous appliqués en base** (réponse `422` si franchis) :

| Règle | Raison |
| --- | --- |
| Profondeur de délégation ≤ 3 | Deux agents qui se délèguent mutuellement du travail boucleraient à l'infini et videraient votre budget LLM en minutes |
| Auto-assignation interdite | Un agent qui se confie sa propre tâche se rappellerait sans fin |
| 200 tâches ouvertes maximum | Contient un emballement |

#### `task.update` — avancement d'une tâche

```json
{
  "event": "task.update",
  "task_id": "9ab2…",
  "status": "done",
  "result": "Clause de résiliation analysée. Risque : préavis de 90 jours…"
}
```

`status` ∈ `todo` | `in_progress` | `waiting_validation` | `done` | `failed` | `cancelled`.

Si la tâche exige une validation, `done` est **automatiquement rétrogradé** en
`waiting_validation` : un agent ne s'auto-valide jamais.

#### `memory.remember` — l'agent retient une information durable

```json
{
  "event": "memory.remember",
  "run_id": "3f1c…",
  "content": "Delta Fret est le plus gros client : 38 % du chiffre d'affaires.",
  "kind": "fact",
  "scope": "organisation",
  "importance": 5,
  "expires_at": null
}
```

`kind` ∈ `fact` | `preference` | `decision` | `summary` | `contact`
`scope` ∈ `organisation` (su de tous les agents) | `agent` (propre à celui-ci)
`importance` de 1 (anecdotique) à 5 (structurant) — pilote ce qui remonte dans
le contexte quand la place manque.

Atlas **déduplique** sur le contenu normalisé : réapprendre une information
connue relève son importance au lieu de créer un doublon. Plafond de 500
souvenirs par organisation (`422 MEMORY_FULL` au-delà).

Les souvenirs pertinents sont réinjectés dans le champ `memory` de chaque
`agent.turn` : **à placer dans le prompt système, pas dans le fil de messages.**

#### `memory.forget` — une information n'est plus valable

```json
{ "event": "memory.forget", "memory_id": "7c4a…" }
```

#### `document.extracted` — texte d'un document

Atlas envoie d'abord `document.uploaded` vers `N8N_DOCUMENT_WEBHOOK_URL` (ou, à
défaut, le webhook générique) avec une **URL signée valable une heure** :

```jsonc
{
  "event": "document.uploaded",
  "document": {
    "id": "…", "name": "contrat.pdf", "mime_type": "application/pdf",
    "size_bytes": 184320,
    "download_url": "https://…"      // signée, expire en 1 h
  },
  "organisation": { "id": "…" },
  "callback_url": "https://votre-domaine/api/webhooks/n8n"
}
```

n8n télécharge, extrait le texte, et rappelle :

```json
{
  "event": "document.extracted",
  "document_id": "…",
  "text": "Contrat de transport entre…",
  "summary": "Accord cadre, préavis 90 jours."
}
```

En cas d'échec, **le même événement** avec `error` à la place de `text` :

```json
{ "event": "document.extracted", "document_id": "…", "error": "PDF protégé." }
```

Un seul événement pour les deux cas, délibérément : cela évite qu'un workflow
oublie de brancher sa sortie d'erreur et laisse un document éternellement
« en cours d'analyse ».

Le texte des documents `ready` est injecté dans le champ `documents` de chaque
`agent.turn`, dans la limite de **15 000 caractères**. Au-delà, les documents
sont annoncés par leur seul titre (`content: null`) : l'agent sait qu'ils
existent. La recherche sémantique (RAG) est prévue en V2.

#### `activity.log` — ligne du journal

```json
{
  "event": "activity.log",
  "run_id": "3f1c…",
  "message": "Manager Commercial a qualifié le lead Atelier Nova.",
  "tone": "green"
}
```

`tone` ∈ `red` | `amber` | `green` | `blue` | `neutral`.

---

## 4. Sécurité — ce qui est vérifié

| Contrôle | Comportement |
| --- | --- |
| Jeton porteur absent ou faux | `401`, comparaison à **temps constant** |
| Signature présente mais invalide | `401` — jamais un simple avertissement |
| Événement rejoué | `200 {"duplicate": true}`, aucune écriture |
| `run_id` inconnu | `404` |
| Exécution déjà clôturée | Ignorée, pas de double message |
| Périmètre | Déduit du `run_id` en base, **jamais** du corps reçu |

Le secret n'est **jamais** transmis dans le corps : chaque partie le détient.

Vérifier la configuration :

```bash
ATLAS_URL=https://votre-domaine N8N_WEBHOOK_SECRET=... ./scripts/test-webhook.sh
```

---

## 5. Squelette de workflow (mode synchrone)

1. **Webhook** — `POST`, chemin `atlas-agent`, *Respond*: `Using Respond to Webhook node`.
2. **Code** — construire la requête LLM :

```javascript
const p = $json.body ?? $json;
const messages = [
  { role: 'system', content: p.agent.system_prompt },
  ...(p.history ?? []).map((m) => ({ role: m.role, content: m.content })),
  { role: 'user', content: p.message },
];
return [{ json: { run_id: p.run_id, agent_slug: p.agent.slug, messages } }];
```

3. **HTTP Request** — `POST https://api.openai.com/v1/chat/completions`,
   authentification par en-tête (`Authorization: Bearer <clé OpenAI>`),
   corps : `{ "model": "gpt-4o", "messages": {{ $json.messages }} }`.
4. **Code** — mettre en forme la réponse :

```javascript
const r = $json;
return [{ json: {
  reply: r.choices[0].message.content,
  model: r.model,
  tokens_in: r.usage?.prompt_tokens,
  tokens_out: r.usage?.completion_tokens,
}}];
```

5. **Respond to Webhook** — renvoyer le JSON de l'étape 4.

**Pour passer en asynchrone** : régler le Webhook sur *Respond immediately*,
et terminer par un **HTTP Request** vers `{{ $json.callback_url }}` avec
`Authorization: Bearer <N8N_WEBHOOK_SECRET>` et le corps de l'événement
`agent.reply`. Brancher aussi la sortie d'erreur vers un `agent.failed`.

> Ce squelette est indicatif : il n'a pas été exécuté sur une instance n8n.
> Les noms de nœuds varient légèrement selon les versions.
