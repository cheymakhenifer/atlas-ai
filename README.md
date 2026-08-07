# Atlas AI

Application Next.js (App Router) + TypeScript + Tailwind + Supabase.
Le design de la maquette HTML est repris à l'identique : mêmes tokens, mêmes
classes, mêmes valeurs. Aucune donnée n'est écrite en dur dans le code — tout
vient de Supabase.

## Démarrer

```bash
npm install
cp .env.example .env.local   # puis renseigner les clés Supabase
npm run dev
```

1. Créer un projet sur [supabase.com](https://supabase.com).
2. Exécuter `supabase/schema.sql` dans le SQL Editor (tables + RLS + triggers).
3. Exécuter **dans l'ordre** les fichiers de `supabase/migrations/`.
4. Renseigner `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
5. Créer un compte depuis `/login`. L'application propose alors de créer son
   entreprise : l'organisation, le rattachement propriétaire et l'équipe des
   huit agents sont installés en une seule opération.
6. Facultatif, en développement : `supabase/seed.example.sql` remplit une
   organisation de démonstration pour voir l'interface avec du contenu.

## Migrations

`supabase/schema.sql` est le socle initial (état 0000). Les évolutions vivent
dans `supabase/migrations/`, numérotées et à appliquer dans l'ordre. Chaque
migration est écrite pour être **rejouable** et **non destructive** : aucun
`drop table`, aucune colonne existante modifiée, aucune personnalisation client
écrasée.

| Migration | Objet |
| --------- | ----- |
| `0001` | Catalogue d'agents (`agent_templates`), `create_organisation()` |
| `0002` | Moteur : `agent_runs`, `webhook_events`, temps réel |
| `0003` | Rattrapage des prompts pour les organisations antérieures |
| `0004` | Tâches et délégation, garde-fous anti-boucle |
| `0005` | Correctif de transtypage dans `decide_task` |
| `0006` | Mémoire persistante (`agent_memories`, `remember`, `recall`) |
| `0007` | Super-administration et journal d'audit |
| `0008` | Correctif : portée des policies plateforme |
| `0009` | Documents : bucket privé et texte extrait |

Une organisation créée **avant** la migration 0001 n'a ni Finance ni RH. Un
administrateur de cette organisation les installe avec :

```sql
select public.sync_organisation_agents('<organisation_id>');
```

## Arborescence

```
app/
  (auth)/login/          Écran de connexion
  (app)/                 Coquille authentifiée (sidebar + contenu)
    dashboard/           Vue d'ensemble
    ceo/                 CEO IA
    juridique/           Manager Juridique
    commercial/          Manager Commercial
    marketing/           Manager Marketing
    finance/             Manager Finance
    rh/                  Manager RH
    assistant/           Assistant Exécutif
    commandes/           Manager Commandes
    documents/           Bibliothèque documentaire
    integrations/        Intégrations
    parametres/          Profil, coûts, mémoire, membres
  admin/                 Console plateforme (super-administrateur)
  api/webhooks/n8n/      Canal entrant du moteur
  api/health/            Sonde de supervision
  onboarding/            Création de la première organisation
  auth/callback/         Échange du code OAuth / confirmation e-mail
  globals.css            Design system (repris de la maquette)

components/
  layout/                Sidebar, navigation, switch d'organisation
  ui/                    Primitives : Card, Tag, Badge, ListRow, Orb…
  dashboard/             KPI, flux d'activité, statut des agents
  agents/                En-tête et carte liste partagés par les pages agent
  chat/                  Conversation avec un agent
  settings/              Profil, membres, déconnexion
  auth/                  Formulaire de connexion

lib/
  supabase/              Clients navigateur, serveur, middleware et admin
  agents/                Moteur, délégation, signature HMAC, documents
  admin/                 Garde et journal d'audit de la console plateforme
  queries/               Lecture des données, une fonction par ressource
  actions/               Server Actions (auth, organisation, chat, tâches…)
  session.ts             Résolution du contexte multi-tenant
  agents.ts              Configuration d'affichage des agents
  format.ts              Formatage monétaire, dates, classes de statut

hooks/                   useSupabase, useCurrentUser, useOrganisation,
                         useRealtimeRefresh
types/                   database.ts (schéma) et index.ts (types applicatifs)
supabase/                schema.sql, migrations/ et jeu de démonstration
scripts/                 migrate.mjs, test-engine-e2e.mjs, test-webhook.sh
docs/                    Contrat d'interface n8n
```

## Multi-tenant

Chaque table métier porte `organisation_id`, chaque appartenance est une ligne
de `memberships` (`organisation_id`, `user_id`, `role`).

- **Organisation active** : mémorisée dans un cookie `httpOnly`, mais toujours
  revalidée contre `memberships` côté serveur. Un identifiant forgé côté client
  ne donne accès à rien.
- **Isolation** : appliquée par la base via RLS. Les policies s'appuient sur
  `current_organisation_ids()`, une fonction `security definer` qui évite la
  récursion des policies sur `memberships`.
- **Contexte de requête** : `getSessionContext()` (dans `lib/session.ts`) résout
  utilisateur, profil, organisation active et organisations accessibles. Il est
  mis en cache par requête via `cache()` de React.
- **Rôles** : `owner`, `admin`, `member`, `viewer`. Lecture ouverte aux membres,
  écriture réservée aux administrateurs.

## Conventions

- Les pages sont des **Server Components** : elles lisent les données et les
  passent en props. Les composants `'use client'` sont limités aux interactions
  (navigation active, formulaires, sélecteur d'organisation).
- Les mutations passent par des **Server Actions** dans `lib/actions/`.
- Les lectures passent par `lib/queries/`, une fonction par ressource, toujours
  filtrée sur `organisation_id`.
- Le style utilise les classes du design system (`globals.css`). Les tokens sont
  aussi exposés à Tailwind (`tailwind.config.ts`) pour les écrans à venir.
- Les libellés de statut et leur tonalité (`tone`) sont stockés en base : ajouter
  un statut ne demande pas de modifier le code.

## Moteur d'agents

Atlas est le **plan de contrôle** (agents, prompts, conversations, exécutions,
coûts). n8n est le **plan d'exécution** (LLM et connecteurs). Le contrat entre
les deux est décrit dans [`docs/n8n-integration.md`](docs/n8n-integration.md).

```
Dirigeant → Server Action → agent_runs (running) → POST n8n ──┐ (retour immédiat)
                                                               │
   UI ← Realtime ← chat_messages ← POST /api/webhooks/n8n ←────┘
```

- `lib/agents/engine.ts` — compose le contexte, trace l'exécution, appelle n8n.
  Accepte une réponse **synchrone** (`{ "reply": … }`) comme un rappel
  **asynchrone** : les deux modes cohabitent sans configuration.
- `app/api/webhooks/n8n/route.ts` — canal entrant. Jeton porteur comparé à temps
  constant, signature HMAC vérifiée si présente, idempotence par `event_id`.
- `agent_runs` — une ligne par tour d'agent : entrée, sortie, erreur, modèle,
  tokens, coût. Base du débogage et de la facturation à l'usage.
- `components/layout/realtime-bridge.tsx` — une souscription Realtime par
  session ; tout changement en base redemande le rendu au serveur.

**Workflow n8n prêt à importer** : [`docs/n8n-atlas-workflow.json`](docs/n8n-atlas-workflow.json),
guide d'import dans [`docs/n8n-workflow-guide.md`](docs/n8n-workflow-guide.md).
Un seul workflow gère les huit agents et tous les événements.

Vérifier la sécurité du webhook :

```bash
ATLAS_URL=http://localhost:3000 N8N_WEBHOOK_SECRET=... ./scripts/test-webhook.sh
```

## Scripts

| Commande               | Effet                                              |
| ---------------------- | -------------------------------------------------- |
| `npm run dev`          | Serveur de développement                           |
| `npm run build`        | Build de production                                |
| `npm run typecheck`    | Vérification TypeScript                            |
| `npm run lint`         | ESLint                                             |
| `npm run db:status`    | Migrations en attente, sans rien appliquer         |
| `npm run db:migrate`   | Applique les migrations en attente                 |
| `npm run test:e2e`     | 78 vérifications de bout en bout sur une vraie base |
| `npm run test:webhook` | Sécurité du webhook entrant                        |

> `npm run db:types` (régénération depuis Supabase) **écraserait**
> `types/database.ts`, écrit et commenté à la main. Ne l'utiliser qu'en
> connaissance de cause, puis relire le diff.

## Mise en production

### Variables obligatoires

Voir `.env.example`. Trois points de vigilance :

- `SUPABASE_SERVICE_ROLE_KEY` **contourne toute la RLS**. Serveur uniquement,
  jamais préfixée `NEXT_PUBLIC_`. Sa fuite compromet toutes les organisations.
- `NEXT_PUBLIC_SITE_URL` doit être l'URL publique réelle : elle sert aux
  redirections d'authentification **et** à construire l'adresse de rappel
  transmise à n8n. Une valeur erronée casse le mode asynchrone silencieusement.
- `SUPABASE_DB_URL` ne sert qu'à `npm run db:migrate`. Ne pas la déployer.

Côté Supabase, ajouter l'URL de production dans **Authentication → URL
Configuration → Redirect URLs**, sans quoi la confirmation d'e-mail échoue.

### Migrations

```bash
npm run db:status    # ce qui sera appliqué
npm run db:migrate   # applique, une transaction par fichier
```

Sur une base déjà migrée à la main, adopter l'existant sans rejouer :

```bash
node scripts/migrate.mjs --mark-applied 0001_x.sql 0002_y.sql
```

### Vérifications

```bash
npm run typecheck && npm run lint && npm run build
npm run test:e2e                     # 78 vérifications sur une vraie base
ATLAS_URL=https://votre-domaine N8N_WEBHOOK_SECRET=… npm run test:webhook
```

`test:e2e` crée puis **supprime** un utilisateur et une organisation de test.
Il est sûr à lancer contre la production, mais il écrit réellement.

### Supervision

`GET /api/health` — non authentifiée, n'expose aucune donnée.
`200` si la base répond, `503` sinon. À brancher sur votre outil de veille.

### Premier super-administrateur

```sql
insert into public.platform_admins (user_id, note)
select id, 'fondateur' from auth.users where email = 'vous@exemple.com'
on conflict (user_id) do nothing;
```

### Avant le premier client payant

- [ ] Sauvegardes : vérifier le *point-in-time recovery* du plan Supabase.
- [ ] Ajuster `ATLAS_MAX_RUNS_PER_HOUR` au volume attendu.
- [ ] Brancher la sortie d'erreur des workflows n8n sur `agent.failed`,
      sinon un échec laisse l'utilisateur devant « l'agent réfléchit ».
- [ ] Content-Security-Policy : non posée (voir `next.config.mjs`), à traiter
      avec un test de non-régression.
