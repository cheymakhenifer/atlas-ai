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
3. Renseigner `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Créer un compte depuis `/login`, puis rattacher l'utilisateur à une
   organisation (une ligne dans `memberships`).
5. Facultatif, en développement : `supabase/seed.example.sql` remplit une
   organisation de démonstration pour voir l'interface avec du contenu.

Tant qu'un utilisateur n'appartient à aucune organisation, l'application
affiche un écran d'accueil dédié plutôt qu'un tableau de bord vide.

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
    assistant/           Assistant Exécutif
    commandes/           Manager Commandes
    integrations/        Intégrations
    parametres/          Paramètres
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
  supabase/              Clients navigateur, serveur et middleware
  queries/               Lecture des données, une fonction par ressource
  actions/               Server Actions (auth, organisation, profil, chat)
  session.ts             Résolution du contexte multi-tenant
  agents.ts              Configuration d'affichage des agents
  format.ts              Formatage monétaire, dates, classes de statut

hooks/                   useSupabase, useCurrentUser, useOrganisation
types/                   database.ts (schéma) et index.ts (types applicatifs)
supabase/                schema.sql et jeu de données de démonstration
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

## Prochaine étape : les workflows

Volontairement non implémentés. Les points d'accroche sont déjà en place :

- `lib/actions/chat.ts` — enregistre le message utilisateur. C'est là que
  l'appel n8n produira la réponse de l'agent.
- `agents.status` / `agents.status_label` — mis à jour par les workflows pour
  refléter l'activité réelle en temps réel.
- `activities` — journal alimenté par les agents, affiché sur le tableau de bord.

## Scripts

| Commande            | Effet                                             |
| ------------------- | ------------------------------------------------- |
| `npm run dev`       | Serveur de développement                          |
| `npm run build`     | Build de production                               |
| `npm run typecheck` | Vérification TypeScript                           |
| `npm run lint`      | ESLint                                            |
| `npm run db:types`  | Régénère `types/database.ts` depuis le projet lié |
