-- =============================================================================
-- Jeu de données de démonstration — DÉVELOPPEMENT UNIQUEMENT
--
-- L'application ne contient aucune donnée en dur : ce fichier sert à remplir
-- une organisation de test pour voir l'interface avec du contenu.
-- Ne pas exécuter en production.
--
-- Mode d'emploi :
--   1. Créez un compte via l'écran de connexion de l'application.
--   2. Récupérez son identifiant : select id, email from auth.users;
--   3. Remplacez la valeur de :user_id ci-dessous, puis exécutez le script.
-- =============================================================================

do $$
declare
  -- ⚠️ À remplacer par l'identifiant de votre utilisateur de test.
  target_user uuid := '00000000-0000-0000-0000-000000000000';
  org_id uuid;
begin
  insert into public.organisations (name, slug)
  values ('Organisation Démo', 'demo')
  on conflict (slug) do update set name = excluded.name
  returning id into org_id;

  insert into public.memberships (organisation_id, user_id, role)
  values (org_id, target_user, 'owner')
  on conflict (organisation_id, user_id) do update set role = 'owner';

  insert into public.agents (organisation_id, slug, name, description, status, status_label, position)
  values
    (org_id, 'ceo', 'CEO IA', 'Arbitre les priorités, synthétise les rapports des managers, propose les décisions', 'active', 'Synthèse hebdo en cours', 1),
    (org_id, 'juridique', 'Manager Juridique', 'Suit les contrats, les échéances et les risques, et prépare les revues', 'attention', '1 clause à valider', 2),
    (org_id, 'commercial', 'Manager Commercial', 'Qualifie les leads, gère le pipeline et programme les relances', 'active', '6 relances programmées', 3),
    (org_id, 'marketing', 'Manager Marketing', 'Pilote les campagnes, le contenu et mesure la performance', 'idle', 'En pause', 4),
    (org_id, 'assistant', 'Assistant Exécutif', 'Gère l''agenda, les e-mails et la préparation des réunions', 'active', 'Agenda à jour', 5),
    (org_id, 'commandes', 'Manager Commandes', 'Suit les commandes, la logistique et la facturation', 'active', '27 commandes suivies', 6)
  on conflict (organisation_id, slug) do nothing;

  insert into public.metrics (organisation_id, key, label, value, delta_label, delta_direction, position)
  values
    (org_id, 'pipeline', 'Pipeline commercial', '148 200 €', '↑ 12 % ce mois-ci', 'up', 1),
    (org_id, 'contracts', 'Contrats en revue', '4', '2 échéances < 5 jours', 'down', 2),
    (org_id, 'orders', 'Commandes en cours', '27', '3 prêtes à expédier', 'up', 3),
    (org_id, 'ai_actions', 'Actions IA aujourd''hui', '63', 'Toutes exécutées', 'up', 4)
  on conflict (organisation_id, key) do nothing;

  insert into public.activities (organisation_id, agent_slug, message, tone, created_at)
  values
    (org_id, 'commercial', 'Manager Commercial a qualifié le lead Atelier Nova et programmé un appel jeudi.', 'green', now() - interval '12 minutes'),
    (org_id, 'juridique', 'Manager Juridique signale une clause de résiliation à revoir dans le contrat Delta Fret.', 'amber', now() - interval '41 minutes'),
    (org_id, 'ceo', 'CEO IA a validé le plan d''action hebdomadaire et l''a transmis à l''équipe.', 'blue', now() - interval '1 hour'),
    (org_id, 'commandes', 'Manager Commandes a expédié la commande #4821 et notifié le client.', 'blue', now() - interval '2 hours'),
    (org_id, 'assistant', 'Assistant Exécutif a réorganisé votre agenda autour du point avec Delta Fret.', 'neutral', now() - interval '3 hours');

  insert into public.decisions (organisation_id, title, rationale, status_label, tone)
  values
    (org_id, 'Prioriser le contrat Delta Fret avant la prospection Atelier Nova', 'Fondé sur l''échéance juridique à 5 jours', 'À trancher', 'amber'),
    (org_id, 'Suspendre la campagne marketing « Rentrée » — ROI sous le seuil', 'Recommandation du Manager Marketing', 'En attente', 'blue'),
    (org_id, 'Valider le plan hebdomadaire transmis à l''équipe', 'Approuvé automatiquement selon les règles définies', 'Validé', 'green');

  insert into public.manager_reports (organisation_id, agent_slug, label, received_at, is_read)
  values
    (org_id, 'juridique', 'Juridique', date_trunc('day', now()) + interval '8 hours 2 minutes', true),
    (org_id, 'commercial', 'Commercial', date_trunc('day', now()) + interval '8 hours 5 minutes', true),
    (org_id, 'marketing', 'Marketing', date_trunc('day', now()) + interval '8 hours 11 minutes', true),
    (org_id, 'commandes', 'Commandes', date_trunc('day', now()) + interval '8 hours 14 minutes', true);

  insert into public.contracts (organisation_id, title, summary, status_label, tone, due_at)
  values
    (org_id, 'Delta Fret — Accord cadre de transport', 'Échéance de résiliation dans 5 jours', 'Urgent', 'red', now() + interval '5 days'),
    (org_id, 'Atelier Nova — NDA prospection', 'En attente de signature', 'En cours', 'amber', now() + interval '20 days'),
    (org_id, 'Studio Lumen — Prestation de service', 'Renouvellement tacite en janvier', 'Actif', 'green', null),
    (org_id, 'Fournisseur Kairo — Achat matériel', 'Clause de garantie à clarifier', 'À revoir', 'blue', null);

  insert into public.deals (organisation_id, name, stage_label, amount_cents)
  values
    (org_id, 'Atelier Nova', 'Qualification — appel prévu jeudi', 1800000),
    (org_id, 'Delta Fret', 'Négociation — en attente juridique', 6400000),
    (org_id, 'Studio Lumen', 'Proposition envoyée', 2250000),
    (org_id, 'Groupe Verdier', 'Closing — signature attendue', 4370000);

  insert into public.campaigns (organisation_id, name, summary, status_label, tone)
  values
    (org_id, 'Rentrée B2B — LinkedIn Ads', 'ROI sous le seuil, en pause recommandée', 'À revoir', 'amber'),
    (org_id, 'Newsletter mensuelle', 'Taux d''ouverture 38 %', 'Active', 'green'),
    (org_id, 'Étude de cas Delta Fret', 'Brouillon en relecture', 'Brouillon', 'blue');

  insert into public.orders (organisation_id, reference, customer, summary, status_label, tone)
  values
    (org_id, '#4821', 'Groupe Verdier', 'Expédiée, suivi transmis au client', 'Expédiée', 'green'),
    (org_id, '#4822', 'Studio Lumen', 'En préparation', 'En cours', 'blue'),
    (org_id, '#4823', 'Delta Fret', 'Bloquée — attente validation contrat', 'Bloquée', 'red');

  insert into public.executive_items (organisation_id, title, summary, status_label, tone, scheduled_at)
  values
    (org_id, 'Point Delta Fret (juridique + commercial)', 'Brief préparé par l''assistant', 'Préparé', 'blue', date_trunc('day', now()) + interval '10 hours 30 minutes'),
    (org_id, 'Appel de qualification Atelier Nova', 'Notes du Manager Commercial jointes', 'Préparé', 'blue', date_trunc('day', now()) + interval '14 hours'),
    (org_id, '3 e-mails en attente de votre validation', 'Réponses rédigées, ton à confirmer', 'À valider', 'amber', null);

  insert into public.integrations (organisation_id, name, description, status, status_label)
  values
    (org_id, 'n8n', 'Orchestrateur des workflows — déclenche les agents et connecte les outils', 'connected', 'Connecté'),
    (org_id, 'Notion', 'Base documentaire — contrats, notes, base de connaissance', 'connected', 'Connecté'),
    (org_id, 'Supabase', 'Base de données relationnelle', 'connected', 'Connecté');
end$$;
