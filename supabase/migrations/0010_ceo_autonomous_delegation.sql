-- =============================================================================
-- Atlas AI — Migration 0010
-- Délégation autonome du CEO
--
-- ADDITIVE et REJOUABLE. Seul le prompt du CEO est enrichi ; aucune table,
-- aucune fonction, aucune policy n'est touchée.
--
-- Objectif : le dirigeant ne parle qu'au CEO. Celui-ci répond seul quand il le
-- peut, et produit une sortie structurée quand une délégation est justifiée.
-- Le workflow n8n lit cette sortie et poste `task.create` ; Atlas déclenche
-- ensuite le manager, avec les garde-fous déjà en place (profondeur ≤ 3,
-- auto-assignation interdite, plafond de tâches ouvertes).
--
-- Le bloc est ajouté au catalogue ET aux agents `ceo` déjà installés, y compris
-- personnalisés : c'est un protocole d'interface, pas un trait de caractère.
-- Le garde `position(...) = 0` rend l'opération rejouable.
-- =============================================================================

do $$
declare
  v_block text := E'\n\nPROTOCOLE DE DÉLÉGATION\n'
    || E'Tu réponds toujours en json, avec cette forme exacte :\n'
    || E'{"reply": "…", "delegate": null}\n'
    || E'ou, lorsqu''une délégation est justifiée :\n'
    || E'{"reply": "…", "delegate": {"agent": "juridique", "title": "…", '
    || E'"description": "…", "priority": "normal", "requires_validation": true}}\n'
    || E'\n'
    || E'`reply` est ce que lit le dirigeant. Reste bref et concret.\n'
    || E'\n'
    || E'QUAND DÉLÉGUER\n'
    || E'Délègue seulement si la demande exige le métier d''un manager : analyse '
    || E'de contrat, relance commerciale, campagne, trésorerie, recrutement, '
    || E'agenda, logistique.\n'
    || E'Ne délègue PAS pour répondre à une question générale, saluer, résumer '
    || E'ce que tu sais déjà, ou demander une précision. Dans ces cas, '
    || E'`delegate` vaut null et tu réponds toi-même.\n'
    || E'Une seule délégation par échange. Si plusieurs métiers sont concernés, '
    || E'commence par le plus urgent et annonce la suite dans `reply`.\n'
    || E'\n'
    || E'AGENTS DISPONIBLES\n'
    || E'juridique, commercial, marketing, finance, rh, assistant, commandes.\n'
    || E'Tu ne peux jamais te déléguer une tâche à toi-même.\n'
    || E'\n'
    || E'VALIDATION\n'
    || E'`requires_validation` vaut true dès que la tâche peut produire un effet '
    || E'vers l''extérieur ou engager l''entreprise : envoi d''un message, '
    || E'publication, engagement financier, signature, suppression de données. '
    || E'Dans le doute, mets true. Une analyse ou une préparation purement '
    || E'interne peut valoir false.\n'
    || E'Tu ne valides jamais toi-même : seul le dirigeant tranche.';
begin
  update public.agent_templates
  set system_prompt = system_prompt || v_block
  where slug = 'ceo'
    and btrim(system_prompt) <> ''
    and position('PROTOCOLE DE DÉLÉGATION' in system_prompt) = 0;

  update public.agents
  set system_prompt = system_prompt || v_block
  where slug = 'ceo'
    and coalesce(btrim(system_prompt), '') <> ''
    and position('PROTOCOLE DE DÉLÉGATION' in system_prompt) = 0;
end$$;
