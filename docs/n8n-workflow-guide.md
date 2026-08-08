# Workflow n8n central — guide d'import

Un **seul** workflow gère les huit agents et tous les événements. Fichier à
importer : [`n8n-atlas-workflow.json`](n8n-atlas-workflow.json).

> Ce workflow n'a pas été exécuté sur une instance n8n : il est construit
> d'après le format d'import et validé structurellement (nœuds, liaisons,
> expressions), mais les noms de paramètres varient légèrement selon les
> versions de n8n. Prévoyez une passe de vérification après import.

---

## 1. Pourquoi un seul workflow

Le prompt système, la mémoire, les documents et la tâche viennent **tous
d'Atlas**, dans le corps de la requête. Le workflow ne connaît donc aucun
agent en particulier : il assemble ce qu'il reçoit et appelle le LLM.

Conséquence directe : **changer le comportement du Manager Juridique se fait
depuis la console Atlas** (`/admin/prompts`), sans toucher à n8n. C'est ce qui
rend le produit administrable sans redéploiement.

---

## 2. Import et configuration

### a. Importer

n8n → **Workflows** → **Import from File** → `n8n-atlas-workflow.json`.

### b. Créer deux credentials `Header Auth`

n8n → **Credentials** → **New** → *Header Auth*.

| Nom | Header | Valeur |
| --- | --- | --- |
| `OpenAI — Authorization` | `Authorization` | `Bearer sk-…` (votre clé OpenAI) |
| `Atlas — Authorization` | `Authorization` | `Bearer <N8N_WEBHOOK_SECRET>` |

`N8N_WEBHOOK_SECRET` est **exactement** la valeur de votre `.env.local`. C'est
elle qu'Atlas vérifie à temps constant sur chaque appel entrant.

> ⚠️ **À refaire après CHAQUE réimport.** Un import écrase la configuration des
> nœuds, donc le rattachement des credentials. Si vous réimportez une version
> corrigée, le nœud `Appel OpenAI` se retrouve sans credential et l'appel
> échoue — le symptôme est un `{"error": "…"}` renvoyé par la branche d'échec.

Rattachez-les à ces nœuds (leur sélecteur de credential est vide à l'import) :

| Nœud | Credential |
| --- | --- |
| `Appel OpenAI` | *OpenAI — Authorization* |
| **`Créer la tâche dans Atlas`** | *Atlas — Authorization* |
| `Renvoyer le texte à Atlas` | *Atlas — Authorization* |
| `Signaler l'échec (document)` | *Atlas — Authorization* |

**Les quatre.** `Créer la tâche dans Atlas` est le plus facile à oublier : il
est en bout de branche, après la réponse au dirigeant. Sans son credential,
Atlas renvoie `401`, le nœud est en `continueRegularOutput`, et **la délégation
échoue en silence** : le CEO annonce qu'il confie le dossier, mais aucune tâche
n'apparaît. Symptôme observé en production.

Pour lister les nœuds à rattacher sans se tromper :

```bash
node -e 'const w=require("./docs/n8n-atlas-workflow.json");
for (const n of w.nodes) if (n.parameters?.authentication === "genericCredentialType")
  console.log(n.name, "->", (n.parameters.url||"").includes("openai") ? "OpenAI" : "Atlas");'
```

### c. Activer et récupérer l'URL

Activez le workflow, copiez l'URL de production du nœud `Webhook Atlas`
(chemin `atlas`), et renseignez dans `.env.local` :

```bash
N8N_AGENT_WEBHOOK_URL=https://<votre-instance>/webhook/atlas
```

Retirez `N8N_CEO_WEBHOOK_URL` : il est prioritaire sur le webhook générique et
continuerait à router le CEO vers l'ancien workflow.

---

## 3. Les nœuds, un par un

### Entrée et aiguillage

| Nœud | Type | Rôle |
| --- | --- | --- |
| `Webhook Atlas` | `webhook` | `POST /atlas`, réponse via *Respond to Webhook* |
| `Quel événement ?` | `switch` | Aiguille sur `{{ $json.body.event }}` |

Trois sorties : `agent.turn`, `document.uploaded`, et une sortie de repli qui
répond `400` — un événement non géré ne doit pas rester sans réponse.

### Branche `agent.turn`

**`Composer le contexte`** (`code`) — le cœur du workflow. Assemble le message
système à partir de ce qu'Atlas envoie :

```javascript
const p = $json.body ?? $json;
const blocks = [p.agent?.system_prompt || ''];
// + mémoire, + documents, + tâche en cours
const messages = [
  { role: 'system', content: blocks.filter(Boolean).join('\n') },
  ...(p.history || []).map((m) => ({ role: m.role, content: m.content })),
  { role: 'user', content: p.message },
];
```

Sortie : `{ run_id, callback_url, agent_slug, openai: { model, messages } }`.

> **Ne codez aucun prompt en dur ici.** Tout doit venir de `p.agent.system_prompt`,
> sinon la console Atlas ne pilote plus rien.

**`Appel OpenAI`** (`httpRequest`) — `POST https://api.openai.com/v1/chat/completions`,
corps `={{ JSON.stringify($json.openai) }}`, timeout 120 s.
`onError: continueErrorOutput` : la sortie d'erreur alimente la branche d'échec.

**`Mettre en forme`** (`code`) — extrait la réponse **et calcule le coût** :

```javascript
const PRICES = { 'gpt-4o': { in: 2.50, out: 10.00 } }; // $ / million de tokens
cost_usd = (tokensIn / 1e6) * price.in + (tokensOut / 1e6) * price.out;
```

C'est ce champ qui alimente la page **Consommation** d'Atlas. Sans lui, le coût
affiché reste à zéro. **Tenez la table de prix à jour.**

**`Répondre à Atlas`** — renvoie le JSON. Atlas est en mode synchrone.

**Branche d'échec** : `Préparer l'échec` → `Répondre (échec)`, qui renvoie
`{"error": "…"}`. Atlas marque alors l'exécution en échec immédiatement.

> **Règle structurante : aucun appel réseau avant un nœud `Respond`.**
> La première version plaçait un `httpRequest` vers `callback_url` dans la
> branche d'échec. Quand cette adresse est injoignable — Atlas en local, n8n
> dans le cloud — ce nœud échoue, la branche s'arrête, aucun `Respond` n'est
> atteint, et **le webhook renvoie un corps vide**. C'est précisément le
> symptôme observé au premier import. En mode synchrone, l'échec se signale
> dans la réponse, pas par un rappel.

### Branche `document.uploaded`

| Nœud | Rôle |
| --- | --- |
| `Répondre (document)` | **En premier** : accuse réception avant tout traitement |
| `Télécharger le fichier` | GET sur `download_url` (URL signée, valable 1 h), sortie binaire |
| `Type de fichier ?` | Aiguille sur `mime_type` : PDF, tableur, ou texte |
| `Extraire (PDF/tableur/texte)` | `extractFromFile` selon le cas |
| `Normaliser le texte` | Ramène les trois sorties à un champ `text` unique |
| `Renvoyer le texte à Atlas` | `document.extracted` vers `callback_url` |

L'accusé de réception est envoyé **avant** le téléchargement : l'analyse d'un
PDF peut durer, et Atlas n'attend pas — il reçoit le texte plus tard par
`document.extracted`. Les nœuds `httpRequest` de cette branche sont en
`continueRegularOutput` : un rappel qui échoue n'interrompt plus rien, puisque
la réponse est déjà partie.

La branche d'erreur envoie **le même événement** avec `error` à la place de
`text` : un document ne reste jamais « en analyse » indéfiniment.

> Les **images** passent par la branche « texte » et ne produiront rien
> d'exploitable. La lecture d'images demande un modèle multimodal : à ajouter
> comme quatrième branche quand vous en aurez besoin.

---

## 4. Contrat — ce qu'Atlas envoie, ce qu'il attend

Le détail complet est dans [`n8n-integration.md`](n8n-integration.md). Résumé :

**Atlas → n8n** (`agent.turn`) :
`run_id`, `trigger`, `organisation`, `agent{slug,name,system_prompt}`, `user`,
`message`, `history[]`, `memory[]`, `documents[]`, `task|null`, `callback_url`.
En-têtes : `X-Atlas-Signature` (HMAC du corps), `X-Atlas-Run-Id`.

**n8n → Atlas** (réponse synchrone) — trois formes possibles :

| Réponse | Interprétation par Atlas |
| --- | --- |
| `{ "reply": "…", "model": …, "tokens_in": …, "cost_usd": … }` | Succès. Message publié, coût enregistré. |
| `{ "error": "…" }` | **Échec.** Exécution marquée en échec, message affiché à l'utilisateur. |
| Corps vide ou sans `reply` | Mode asynchrone présumé : Atlas attend un rappel. Le corps reçu est conservé dans `agent_runs.output` pour diagnostic. |

Seul `reply` est obligatoire en cas de succès ; les autres alimentent le suivi
des coûts.

---

## 5. Délégation autonome du CEO

Le dirigeant ne parle qu'au CEO. Celui-ci répond seul quand il le peut, et
produit une sortie structurée quand une délégation est justifiée.

**Mécanique**

1. `Composer le contexte` active `response_format: json_object` **pour le CEO
   uniquement**. Les managers répondent en texte libre : leur imposer du JSON
   dégraderait leurs réponses sans rien apporter.
2. Le CEO renvoie `{"reply": "…", "delegate": {…} | null}`. Le format est décrit
   dans son prompt système, administrable depuis `/admin/prompts`.
3. `Mettre en forme` extrait les deux champs.
4. **`Répondre à Atlas` part en premier** — le dirigeant voit la réponse
   immédiatement.
5. **Ensuite** seulement, `Créer la tâche dans Atlas` poste `task.create`.
   Atlas déclenche alors le manager, et le résultat remonte en attente de
   validation.

**Garde-fous, et où ils vivent**

| Règle | Appliquée où |
| --- | --- |
| Le CEO ne délègue pas inutilement | Prompt système |
| Une seule délégation par échange | Prompt système |
| Agent inconnu ou titre vide rejeté | Nœud `Mettre en forme` |
| Auto-délégation du CEO rejetée | Nœud `Mettre en forme` **et** `create_agent_task` |
| Pas de cascade : un agent déclenché par délégation ne délègue pas | Nœud `Composer le contexte` (`trigger !== 'delegation'`) |
| Profondeur ≤ 3, plafond de 200 tâches ouvertes | Base (`create_agent_task`) |
| `requires_validation` vrai par défaut | Nœud `Préparer la délégation` **et** webhook Atlas |
| Un agent ne valide jamais son propre travail | Base (`update_agent_task`) |

Les règles critiques sont doublées : côté workflow **et** côté base. Un
workflow modifié ne peut pas contourner les garde-fous.

**Tester la logique sans n8n**

```bash
npm run test:workflow   # 29 vérifications sur le code des nœuds
```

Le script extrait le JavaScript des nœuds `Code` du fichier JSON et l'exécute
contre des réponses OpenAI réalistes. Il attrape les régressions de parsing
avant tout import.

## 6. Les autres événements

| Pour que l'agent… | Événement à poster |
| --- | --- |
| retienne une information | `memory.remember` |
| mette à jour son statut | `agent.status` |
| écrive au journal | `activity.log` |

Même adresse `callback_url`, même credential *Atlas — Authorization*.

---

## 7. Vérifier après import

```bash
# 1. le webhook entrant d'Atlas est bien protégé
ATLAS_URL=https://votre-domaine N8N_WEBHOOK_SECRET=… npm run test:webhook

# 2. la chaîne complète, sur une organisation de test créée puis supprimée
npm run test:e2e
```

Puis, dans l'interface : écrivez au CEO. Si la réponse arrive et que la page
**Paramètres → Consommation** affiche un coût non nul, tout est branché.

## Isoler une réponse vide — procédure

Si le webhook répond `200` avec un corps vide, **ne cherchez pas dans le gros
workflow**. Importez d'abord [`n8n-atlas-ping.json`](n8n-atlas-ping.json) :
3 nœuds, aucun credential, aucun appel externe, chemin `atlas-ping`.

```bash
curl -s -X POST https://<votre-instance>/webhook/atlas-ping \
  -H 'Content-Type: application/json' \
  -d '{"event":"agent.turn","agent":{"slug":"ceo"}}'
```

| Résultat | Conclusion |
| --- | --- |
| `{"reply":"PONG — …"}` | Le webhook et le nœud *Respond* fonctionnent. Le problème est **en aval** dans le gros workflow : Switch, appel OpenAI, ou une branche qui n'atteint aucun *Respond*. |
| Corps vide | Le problème est **dans le webhook lui-même**. Vérifiez que *Respond* vaut bien **« Using Respond to Webhook node »** et non « Immediately ». C'est le réglage le plus souvent perdu à l'import. |

Cette bissection prend deux minutes et tranche définitivement.

### Le workflow répond 200 avec un corps VIDE

Observé lors du premier import réel. Atlas interprète alors la réponse comme un
accusé de réception asynchrone, garde l'exécution ouverte, et attend un rappel
qui n'arrive jamais. La tâche reste « en cours », l'utilisateur ne voit rien.

Depuis Atlas, ouvrez la table `agent_runs` : la colonne `output` conserve
désormais le statut HTTP et le corps reçu, avec la mention
`asynchrone_presume`. C'est le point de départ du diagnostic.

Côté n8n, ouvrez **Executions** et regardez le dernier passage. Trois causes,
par ordre de fréquence :

1. **Les credentials ne sont pas rattachés.** Le nœud `Appel OpenAI` échoue,
   la branche d'erreur échoue à son tour sur `Signaler l'échec à Atlas` (même
   problème de credential), et plus aucun `Respond to Webhook` n'est atteint.
   → Vérifiez les 4 nœuds listés au §2b.
2. **Le workflow n'est pas activé** (bascule *Active* en haut à droite). Un
   workflow inactif répond mais n'exécute pas la chaîne.
3. **L'expression de réponse.** `Respond with: JSON` attend un **objet**, pas
   une chaîne : `={{ $json }}` et non `={{ JSON.stringify($json) }}`.
   Corrigé dans le fichier livré.

### Symptômes courants

| Symptôme | Cause probable |
| --- | --- |
| « L'agent réfléchit » sans fin | Branche d'échec non branchée sur `agent.failed` |
| Coût à zéro | `Mettre en forme` ne renvoie pas `cost_usd` |
| Le Juridique répond comme le CEO | Un prompt est codé en dur dans n8n au lieu d'utiliser `p.agent.system_prompt` |
| Document bloqué « en analyse » | `document.extracted` jamais renvoyé |
| `401` sur les rappels | Credential *Atlas — Authorization* absent ou secret différent |
