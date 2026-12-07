# Journal des versions

## 0.4.0 — 7 décembre 2026 — Lot 3 (pensée et discipline)
- PULSE : routines en brouillon puis actives (titre et règle d'accomplissement exigés), dix cadences (quotidienne, certains jours, plusieurs fois par jour, quota hebdomadaire avec ou sans jours distincts, hebdomadaire, mensuelle et annuelle avec règle des jours absents — 31, 29 février —, tous les N jours/semaines, ponctuelle, conditionnelle sans pénalité), aperçu des prochaines occurrences.
- Règle d'accomplissement oui/non ou à niveaux (minimum, standard, avancé, unité) ; option « le minimum compte dans la série ».
- Occurrences dérivées de la règle, seules les saisies sont stockées (une par créneau, clé métier unique entre appareils) ; fait, quantité, protection (si autorisée), manqué confirmé, annulation motivée ; toute correction exige un motif et reste dans l'historique.
- Quota hebdomadaire évalué à partir de séances séparées (aucun conflit entre appareils), retrait possible.
- Semaine : grille routines × jours avec état en texte et symbole (jamais la couleur seule), navigation entre semaines, légende ; un jour sans donnée est « inconnu », jamais réussi ni compté comme zéro.
- Séries et taux calculés (jamais stockés) : série actuelle, record, série « non confirmée » quand des données manquent, protections, taux réel, standard, part d'inconnues, taux sur données connues, « non applicable » sans occurrence échue.
- Changer la règle : nouvelle version effective au plus tôt demain, passé et jour même inchangés ; pause/reprise (périodes en pause neutres), fin, archivage.
- Reprise : au-delà de 2 jours sans engagement essentiel renseigné, point court (obstacle, action de 5 minutes créée seulement si saisie) ; au-delà de 7 jours, programme allégé ; retards conservés, rien n'est replanifié automatiquement.
- FORGE : tableau des idées par état (à explorer, à agir, différé, archivé), filtres type/tag/collection, ordre manuel ; fiche avec texte original, titre, synthèse, champs propres au type (idée, réflexion, question, hypothèse), tags, collection libre, report ; conversions en action, projet, concept ou décision (brouillons reliés).
- Décisions : problème, options, critères, faits, hypothèses, confiance, risques, conséquences, choix, justification, résultat attendu, date de réexamen ; « Consigner » fige le raisonnement ; réexamens stockés séparément (jamais de réécriture) ; révision = nouvelle décision liée par la relation `REEXAMINE`, l'ancienne passe « remplacée » à la consignation ; action créée depuis la décision.
- FOCUS : routines du jour avec validation rapide des routines oui/non, décisions à réexaminer, alerte de reprise.
- Navigation : barre inférieure FOCUS, CORTEX, FORGE, Plus (SAS et PULSE dans Plus) ; SCAN étendu (décisions, réexamens, routines, notes d'occurrence) ; lien « Clarifier dans FORGE » depuis le SAS.
- Correction de cadrage : le domaine d'un concept CORTEX est désormais un texte libre avec suggestions des seuls domaines déjà saisis (la liste prédéfinie du Lot 2 a été retirée).
- Rappel de routine : préférence enregistrée ; l'envoi des notifications arrive au Lot 4.

## 0.3.0 — 7 décembre 2026 — Lot 2 (direction et apprentissage)
- HORIZON : arbre vision → objectif → projet → jalon avec inspecteur ; objectif SMART en brouillon (champs partiels), activation conditionnée (critère + première action ou préparation) ; 8 types de cibles (§7.2) avec progression honnête (non mesurable, statut quand départ = cible, aucun pourcentage pour un qualitatif sans preuve, barre bornée, recul/dépassement explicites) ; mesures datées ; résultats validés comptés une fois ; revue (prolonger, réduire, poursuivre, suspendre, abandonner) qui conserve cible et échéance antérieures ; réalisation sur preuve ou validation explicite.
- Projets : statuts, colonnes À faire/En cours/Terminé, prochaine action, recommandation de 3 projets actifs au plus (dépassement motivé), jalons validés sur preuve ; actions rattachables à un projet et à un objectif.
- CORTEX : bibliothèque filtrable (domaine, état, niveau démontré, provenance), fiche concept (définition personnelle, exemples, limites, source ou « non vérifiée », alias), détection de doublons sans fusion automatique, fusion de synonymes (alias, sources, questions, liens conservés), questions de rappel, activation des révisions avec J0 distinct de la capture.
- Moteur AT-REV : jalons J+1/3/7/14/30 ancrés à J0, consolidation le lendemain d'un échec, rattrapage groupé après absence (une seule tentative comptée), « non évalué » jamais compté comme réussite, maintenance J+60/J+90, archivage sans relance ; échéancier calculé à partir des seules tentatives (aucun doublon possible entre appareils).
- Rappel actif : question, réponse libre conservée en brouillon, aide tracée, correction masquée puis côte à côte, cinq évaluations ; file de révisions (consolidations, retards, dues), plafond quotidien réglable ; révisions dues affichées dans FOCUS.
- Niveaux de maîtrise N0–N5 : niveau démontré calculé à partir des preuves, distinct du niveau déclaré ; applications et explications critiques invalidables (recalcul).
- Sources (provenance IA signalée), compétences (critères, déclaré / démontré, applications).
- Relations typées (§5.1) depuis n'importe quelle fiche, visibles dans les deux sens, sans doublon ; conversion d'une pensée du SAS en projet ou en concept ; SCAN étendu (concepts, sources, questions, compétences, visions, objectifs, projets, jalons, alias, tags).
- Barre inférieure conforme au cadrage : FOCUS, CORTEX, SAS (FORGE au Lot 3), Plus.

## 0.2.0 — 7 décembre 2026 — Lot 1 (noyau quotidien)
- FOCUS : perspectives Action et Orbite ; disponibilité du moment ; mission principale + 2 secondaires classées selon PIL-01…04 avec raisons visibles ; épinglage jamais déplacé, épinglage périmé signalé ; arbitrage quand plusieurs échéances réelles sont urgentes ; actions exclues (bloquées, prérequis non faits) listées avec leur motif ; échéances à 7 jours ; écran de bienvenue sans donnée pré-remplie.
- Actions : création (titre seul obligatoire), brouillon/activation, impact, priorité, échéance réelle ou indicative, date planifiée distincte, durées estimée et minimale, prérequis sans cycle, preuve exigée, statuts (bloquée, reportée, annulée, réouverture avec motif), historique, sessions manuelles datées.
- PLONGÉE : minuteur stocké en segments dans IndexedDB (reprend après fermeture, rechargement ou pliage), pause/reprise, alerte de durée anormale, une seule session active.
- Clôture : complet / partiel / abandonné ; seul « complet » termine l'action ; preuve déclarée obligatoire si exigée ; prochaine étape obligatoire si partiel ; durée corrigeable (mesurée conservée) ; tri proposé des pensées capturées pendant la session (PIL-07).
- Bilan du jour : faits calculés (sessions, minutes, actions terminées, captures) et champs déclaratifs facultatifs, brouillon ou validation.
- SCAN : recherche locale hors ligne insensible aux accents, filtres type/pilier/date/corbeille, « retirer les filtres » quand rien n'est trouvé.
- SAS : classement (à explorer, à agir, différé, archivé), onglet « Classées », conversion en action brouillon reliée (relation `ASSOCIE_A`), original conservé ; ÉCLAIR accepte type et pilier facultatifs.
- Icônes du pack V2 ; navigation : Actions, PLONGÉE, SCAN (rail), Actions et SAS (barre inférieure), bouton de recherche en tête.

## 0.1.0 — 7 décembre 2026 — Lot 0 (fondations)
- Schéma Supabase : magasin d'objets, journal d'idempotence, conflits, RLS, fonctions `byk_push` / `byk_pull`.
- Base locale IndexedDB par compte, file d'opérations persistante, brouillons.
- Moteur de synchronisation PUSH/ACK/PULL/RETRY/CONFLICT/RECONCILIATION, déclencheurs multiples.
- Écran de conflits avec résolution.
- Authentification email/mot de passe, récupération, mode local hors ligne pour un compte déjà ouvert.
- PWA installable : manifeste, icônes, service worker, navigation hors ligne, mise à jour à la demande.
- Coquille adaptative (barre inférieure / rail), ÉCLAIR (capture), SAS (liste/détail, clarification, corbeille, purge), FOCUS minimal.
- Réglages : 6 thèmes, texture, texte agrandi, protection du stockage, export JSON complet.
- Renommage des organes (FOCUS, HORIZON, CORTEX, FORGE, PULSE, PRISME…).
- Tests : unitaires, SQL, e2e de synchronisation, fumée navigateur hors ligne.
