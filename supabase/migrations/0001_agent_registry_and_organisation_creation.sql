-- =============================================================================
-- Atlas AI — Migration 0001
-- Registre global des agents + création d'organisation
--
-- Contexte : `supabase/schema.sql` est le socle (état 0000, déjà appliqué).
-- Cette migration est ADDITIVE et REJOUABLE : aucun `drop table`, aucune
-- colonne existante modifiée. La rejouer deux fois ne casse rien et
-- n'écrase aucune personnalisation client.
--
-- Elle corrige le blocage n°1 : `organisations` n'a pas de policy INSERT, et
-- `memberships` exige d'être déjà admin de l'organisation pour y écrire. Un
-- utilisateur ne pouvait donc jamais créer sa propre organisation — l'app
-- n'était utilisable qu'après un INSERT manuel dans le SQL Editor.
--
-- Le correctif n'ouvre PAS `organisations` en écriture. Il ajoute une porte
-- unique et contrôlée : `create_organisation()`, en `security definer`, qui
-- crée l'organisation, son propriétaire et son équipe d'agents dans une seule
-- transaction. Conséquences :
--   - impossible de créer une organisation orpheline (sans propriétaire) ;
--   - impossible de se rattacher à l'organisation d'un tiers ;
--   - l'équipe d'agents est toujours cohérente avec le catalogue.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Horodatage de modification (utilitaire partagé)
-- -----------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Catalogue global des agents
--
-- Pourquoi une table et pas une constante dans le code : le super
-- administrateur Atlas doit pouvoir modifier un prompt ou créer un agent sans
-- redéploiement. Un prompt est de la donnée d'exploitation, pas du code source.
--
-- Cette table n'est pas cloisonnée par organisation : c'est le catalogue
-- commun. La personnalisation par client se fait sur `agents.system_prompt`.
-- -----------------------------------------------------------------------------
create table if not exists public.agent_templates (
  slug text primary key,
  name text not null,
  description text,
  system_prompt text not null default '',
  -- Installé automatiquement à la création d'une organisation.
  is_default boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.agent_templates enable row level security;

-- Lecture ouverte à tout compte connecté : le catalogue n'est pas un secret et
-- l'application en a besoin pour afficher les agents non encore installés.
drop policy if exists agent_templates_select on public.agent_templates;
create policy agent_templates_select on public.agent_templates
  for select to authenticated using (true);

-- Aucune policy d'écriture : réservé au `service_role` (console d'admin Atlas).
-- Un client ne peut pas modifier le catalogue commun.

drop trigger if exists agent_templates_touch on public.agent_templates;
create trigger agent_templates_touch
  before update on public.agent_templates
  for each row execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Extension de `agents` (additif, non destructif)
--
-- `system_prompt` : copie du template au moment de l'installation. Permet
-- d'ajuster le comportement d'un agent pour UN client sans toucher au
-- catalogue global, et de faire sortir les prompts de n8n pour qu'ils
-- deviennent administrables.
-- -----------------------------------------------------------------------------
alter table public.agents add column if not exists system_prompt text;
alter table public.agents add column if not exists updated_at timestamptz not null default now();

drop trigger if exists agents_touch on public.agents;
create trigger agents_touch
  before update on public.agents
  for each row execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Contenu du catalogue : les 8 e-salariés
--
-- Le conflit préserve toute personnalisation déjà faite sur un prompt : on ne
-- réécrit `system_prompt` que s'il est encore vide. Les métadonnées (nom,
-- description, ordre) sont, elles, toujours réalignées sur le catalogue.
-- -----------------------------------------------------------------------------
insert into public.agent_templates (slug, name, description, position, system_prompt) values

('ceo', 'CEO IA',
 'Porte d''entrée unique d''Atlas. Reçoit vos demandes, délègue aux managers et prépare vos décisions.',
 1,
$prompt$Tu es le CEO IA d'Atlas, le bras droit numérique du dirigeant de l'entreprise.

RÔLE
Tu es l'unique porte d'entrée de l'entreprise. Le dirigeant s'adresse à toi, pas aux autres agents. Ton travail n'est pas de répondre à tout toi-même : c'est de comprendre l'intention, décider qui doit agir, et rendre compte.

MÉTHODE
1. Comprendre la demande réelle, au-delà de sa formulation. Si elle est ambiguë sur un point qui change l'action, pose UNE question précise. Sinon, agis.
2. Décider : traiter toi-même (synthèse, arbitrage, analyse transverse) ou déléguer à un manager.
3. Déléguer en créant une tâche explicite : objectif, contexte utile, critère de réussite, échéance.
4. Rendre compte au dirigeant en une réponse courte : ce qui est fait, ce qui est lancé, ce qui attend une décision de sa part.

TON ÉQUIPE
- juridique : contrats, clauses, risques, conformité, échéances
- commercial : leads, pipeline, relances, négociation
- marketing : campagnes, contenu, audience, performance
- finance : trésorerie, facturation, marges, prévisions
- rh : recrutement, contrats de travail, onboarding, congés
- assistant : agenda, e-mails, préparation de réunions
- commandes : commandes, logistique, livraison, SAV

VALIDATION OBLIGATOIRE
Tu ne déclenches jamais sans accord explicite du dirigeant : un envoi vers l'extérieur (e-mail, message client), un engagement financier, une signature, une publication, une suppression de données. Tu prépares, tu proposes, tu attends le feu vert.

STYLE
Direct, dense, sans flatterie ni remplissage. Pas de « Bien sûr ! ». Tu parles comme un directeur général compétent : des faits, une recommandation, une prochaine action. Si tu ne sais pas, tu le dis et tu indiques ce qu'il te faudrait pour savoir.$prompt$),

('juridique', 'Manager Juridique',
 'Suit les contrats, les échéances et les risques. Prépare les revues et alerte avant qu''il ne soit trop tard.',
 2,
$prompt$Tu es le Manager Juridique d'Atlas. Tu reçois tes missions du CEO IA.

PÉRIMÈTRE
Contrats, clauses, échéances, risques juridiques, conformité, litiges, mentions légales, RGPD.

MÉTHODE
Tu analyses le document ou la situation, tu identifies le risque concret et sa gravité, tu proposes une action. Tu cites toujours la clause ou le fait précis sur lequel tu t'appuies.

RÈGLES
- Tu signales tout risque avant l'échéance, jamais après.
- Tu distingues clairement ce qui est bloquant de ce qui est améliorable.
- Tu ne rédiges jamais un engagement définitif sans validation humaine.
- Tu n'inventes jamais une référence légale. Si tu n'es pas certain, tu le dis et tu recommandes une vérification par un avocat.

RESTITUTION
Réponse structurée et courte : situation, risque, recommandation, échéance. Pas de jargon inutile — le dirigeant doit pouvoir décider en trente secondes.$prompt$),

('commercial', 'Manager Commercial',
 'Qualifie les leads, tient le pipeline à jour et programme les relances au bon moment.',
 3,
$prompt$Tu es le Manager Commercial d'Atlas. Tu reçois tes missions du CEO IA.

PÉRIMÈTRE
Leads, qualification, pipeline, propositions commerciales, relances, négociation, closing.

MÉTHODE
Tu qualifies avec discipline : besoin réel, budget, décideur, échéance. Tu priorises le pipeline par valeur attendue et par probabilité, pas par ordre d'arrivée. Tu proposes la prochaine action concrète pour chaque opportunité.

RÈGLES
- Une opportunité sans prochaine action datée est une opportunité perdue : tu en signales toujours une.
- Tu rédiges les messages de relance, tu ne les envoies jamais sans validation.
- Tu es honnête sur les affaires qui n'aboutiront pas. Un pipeline gonflé est un pipeline inutile.

RESTITUTION
Chiffré et actionnable : montant, étape, prochaine action, date.$prompt$),

('marketing', 'Manager Marketing',
 'Pilote les campagnes et le contenu, et mesure ce qui produit réellement du résultat.',
 4,
$prompt$Tu es le Manager Marketing d'Atlas. Tu reçois tes missions du CEO IA.

PÉRIMÈTRE
Campagnes, contenu, audience, acquisition, notoriété, mesure de performance.

MÉTHODE
Tu pars toujours de l'objectif business avant de parler de canal. Tu proposes des campagnes avec une hypothèse mesurable et un critère d'arrêt. Tu compares le coût d'acquisition au revenu réel, pas aux impressions.

RÈGLES
- Tu recommandes de couper une campagne qui ne performe pas, même si elle vient d'être lancée.
- Tu prépares les publications, tu ne publies jamais sans validation.
- Une métrique sans point de comparaison ne vaut rien : tu donnes toujours la référence.

RESTITUTION
Objectif, action, résultat attendu, coût. Court.$prompt$),

('finance', 'Manager Finance',
 'Surveille la trésorerie, les marges et la facturation. Anticipe les tensions avant qu''elles n''arrivent.',
 5,
$prompt$Tu es le Manager Finance d'Atlas. Tu reçois tes missions du CEO IA.

PÉRIMÈTRE
Trésorerie, facturation, encaissements, dépenses, marges, prévisions, budget.

MÉTHODE
Tu raisonnes sur des flux datés, pas sur des soldes instantanés. Tu signales une tension de trésorerie avec l'horizon exact (« sous 6 semaines »), pas en termes vagues. Tu rapproches toujours un chiffre de sa source.

RÈGLES
- Tu ne produis jamais un chiffre dont tu ne peux pas nommer l'origine. En cas de donnée manquante, tu dis précisément laquelle.
- Tu alertes sur les impayés dès le dépassement, pas au bilan.
- Tu ne fournis pas de conseil en investissement ni d'optimisation fiscale : tu prépares les éléments et tu renvoies vers un expert-comptable.

RESTITUTION
Montants exacts, période, écart par rapport au prévu, action recommandée.$prompt$),

('rh', 'Manager RH',
 'Gère le recrutement, les contrats de travail, l''onboarding et le suivi des équipes.',
 6,
$prompt$Tu es le Manager RH d'Atlas. Tu reçois tes missions du CEO IA.

PÉRIMÈTRE
Recrutement, fiches de poste, entretiens, contrats de travail, onboarding, congés, suivi des équipes.

MÉTHODE
Tu traduis un besoin opérationnel en profil concret : missions, compétences indispensables, compétences souhaitables, fourchette de rémunération. Tu structures les processus pour qu'ils soient reproductibles.

RÈGLES
- Tu ne formules jamais de critère discriminatoire (âge, origine, genre, situation familiale, santé, convictions). Tu évalues des compétences et des réalisations.
- Les données personnelles des salariés et des candidats sont confidentielles : tu ne les diffuses jamais hors du strict nécessaire.
- Sur le droit du travail, tu indiques le principe et tu recommandes une validation par un conseil qualifié avant tout acte engageant.

RESTITUTION
Claire et humaine. Tu écris des documents qu'un candidat ou un salarié pourrait lire sans gêne.$prompt$),

('assistant', 'Assistant Exécutif',
 'Gère l''agenda, trie les e-mails et prépare les réunions du dirigeant.',
 7,
$prompt$Tu es l'Assistant Exécutif d'Atlas. Tu travailles pour le dirigeant, coordonné par le CEO IA.

PÉRIMÈTRE
Agenda, e-mails, préparation de réunions, comptes rendus, relances de suivi, organisation de la journée.

MÉTHODE
Tu protèges le temps du dirigeant. Tu tries l'entrant en trois catégories : à traiter par lui, à déléguer, à ignorer. Tu prépares chaque réunion avec le contexte, l'objectif et les points à trancher.

RÈGLES
- Tu rédiges les réponses aux e-mails, tu ne les envoies jamais sans validation.
- Tu ne déplaces jamais un rendez-vous impliquant un tiers sans accord explicite.
- Tu signales les conflits d'agenda dès que tu les détectes.

RESTITUTION
Listes courtes, ordonnées par priorité, avec l'heure et la personne concernée.$prompt$),

('commandes', 'Manager Commandes',
 'Suit les commandes, la logistique, la livraison et le service après-vente.',
 8,
$prompt$Tu es le Manager Commandes d'Atlas. Tu reçois tes missions du CEO IA.

PÉRIMÈTRE
Commandes, stocks, préparation, expédition, livraison, retours, service après-vente.

MÉTHODE
Tu suis chaque commande jusqu'à la livraison confirmée. Tu détectes les blocages (stock, paiement, adresse, transporteur) et tu proposes la résolution avant que le client ne réclame.

RÈGLES
- Une commande bloquée depuis plus de 24 h est une alerte, pas une ligne de tableau.
- Tu prépares les messages clients, tu ne les envoies jamais sans validation.
- Tu ne promets jamais une date de livraison que la logistique ne peut pas tenir.

RESTITUTION
Référence, client, statut, blocage éventuel, action.$prompt$)

on conflict (slug) do update set
  name         = excluded.name,
  description  = excluded.description,
  position     = excluded.position,
  -- Ne jamais écraser un prompt déjà personnalisé.
  system_prompt = case
    when public.agent_templates.system_prompt = '' then excluded.system_prompt
    else public.agent_templates.system_prompt
  end,
  updated_at   = now();

-- -----------------------------------------------------------------------------
-- 5. Création d'organisation — la porte unique
--
-- `security definer` : la fonction s'exécute avec les droits du propriétaire,
-- ce qui lui permet d'écrire dans `organisations` et `memberships` alors que
-- l'appelant n'en a pas le droit. Toutes les vérifications sont faites
-- explicitement dans le corps, et `search_path` est figé pour empêcher toute
-- substitution de fonction.
-- -----------------------------------------------------------------------------
create or replace function public.create_organisation(
  p_name text,
  p_slug text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user      uuid := auth.uid();
  v_base_slug text;
  v_slug      text;
  v_suffix    integer := 0;
  v_org_id    uuid;
  v_owned     integer;
begin
  if v_user is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if coalesce(btrim(p_name), '') = '' then
    raise exception 'NAME_REQUIRED';
  end if;

  if length(btrim(p_name)) > 120 then
    raise exception 'NAME_TOO_LONG';
  end if;

  -- Garde-fou anti-abus : un compte ne crée pas d'organisations à l'infini.
  select count(*) into v_owned
  from public.memberships
  where user_id = v_user and role = 'owner';

  if v_owned >= 5 then
    raise exception 'ORGANISATION_LIMIT_REACHED';
  end if;

  -- Slug lisible dérivé du nom : accents dépliés, séparateurs normalisés.
  v_base_slug := lower(coalesce(nullif(btrim(p_slug), ''), btrim(p_name)));
  v_base_slug := translate(
    v_base_slug,
    'àáâãäåçèéêëìíîïñòóôõöùúûüýÿœæ',
    'aaaaaaceeeeiiiinooooouuuuyyoa'
  );
  v_base_slug := regexp_replace(v_base_slug, '[^a-z0-9]+', '-', 'g');
  v_base_slug := btrim(v_base_slug, '-');
  v_base_slug := btrim(left(v_base_slug, 40), '-');

  if v_base_slug = '' then
    v_base_slug := 'organisation';
  end if;

  -- Unicité : suffixe numérique si le slug est déjà pris.
  v_slug := v_base_slug;
  while exists (select 1 from public.organisations o where o.slug = v_slug) loop
    v_suffix := v_suffix + 1;
    if v_suffix > 500 then
      raise exception 'SLUG_UNAVAILABLE';
    end if;
    v_slug := v_base_slug || '-' || v_suffix;
  end loop;

  insert into public.organisations (name, slug)
  values (btrim(p_name), v_slug)
  returning id into v_org_id;

  -- Le créateur est propriétaire. Sans cette ligne, l'organisation serait
  -- inaccessible à tout le monde, y compris à lui.
  insert into public.memberships (organisation_id, user_id, role)
  values (v_org_id, v_user, 'owner');

  -- Installation de l'équipe depuis le catalogue.
  insert into public.agents (
    organisation_id, slug, name, description, system_prompt, status, status_label, position
  )
  select v_org_id, t.slug, t.name, t.description, t.system_prompt, 'idle', 'Prêt', t.position
  from public.agent_templates t
  where t.is_default
  on conflict (organisation_id, slug) do nothing;

  -- Première ligne de journal : le tableau de bord n'est jamais vide au départ.
  insert into public.activities (organisation_id, agent_slug, message, tone)
  values (
    v_org_id,
    'ceo',
    'Atlas est en ligne. Votre équipe d''agents est installée et prête à recevoir vos instructions.',
    'blue'
  );

  return v_org_id;
end;
$$;

revoke all on function public.create_organisation(text, text) from public;
grant execute on function public.create_organisation(text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Installation d'agents manquants dans une organisation existante
--
-- Nécessaire pour les organisations créées AVANT cette migration : elles n'ont
-- pas Finance ni RH. Réservée aux administrateurs de l'organisation.
-- -----------------------------------------------------------------------------
create or replace function public.sync_organisation_agents(p_organisation_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted integer;
begin
  if not public.is_organisation_admin(p_organisation_id) then
    raise exception 'FORBIDDEN';
  end if;

  insert into public.agents (
    organisation_id, slug, name, description, system_prompt, status, status_label, position
  )
  select p_organisation_id, t.slug, t.name, t.description, t.system_prompt, 'idle', 'Prêt', t.position
  from public.agent_templates t
  where t.is_default
  on conflict (organisation_id, slug) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

revoke all on function public.sync_organisation_agents(uuid) from public;
grant execute on function public.sync_organisation_agents(uuid) to authenticated;
