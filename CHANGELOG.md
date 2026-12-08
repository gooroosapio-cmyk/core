# Journal des versions

## 0.7.0 — 9 décembre 2026 — Compléments
- Cycles de 90 jours (O40, §3.3) : écran Cycles (HORIZON → « Cycles de 90 jours », ou Plus). Brouillon sans date imposée ; démarrage seulement avec une date de départ choisie et une intention ; quatre phases proposées (J1–7, J8–30, J31–60, J61–90), toutes modifiables (bornes, noms, accent, division, retrait), sans aucun blocage ni progrès présumé ; objectifs associés (un cycle au plus par objectif, cible et échéance inchangées) ; un seul cycle principal actif recommandé (en garder deux exige une confirmation) ; clôture ou abandon sans toucher aux objectifs.
- Bilan de cycle (S32, VIS-08) : faits calculés sur la période, progression de chaque objectif, décision de poursuite proposée par objectif (consignée, jamais appliquée automatiquement : la revue de l'objectif reste le seul endroit qui change cible, échéance ou statut), progrès, ressources, pertinence, obstacles, intention suivante. À la validation, les faits sont figés ; une revalidation conserve la version précédente (T34). Un objectif suspendu reste « suspendu », jamais compté comme échec (T55).
- FOCUS affiche le cycle en cours (jour et phase) ; ENGRAM : cycle démarré, clôturé, bilan de cycle (E74) ; SCAN : cycles.
- PIL-06 : à la clôture d'une session « complète », une preuve peut être un fichier (photo, document, 10 Mo au plus) ; il satisfait une preuve exigée, est joint à l'action (« Preuve de clôture ») et part au stockage à la synchronisation. La session passe « terminée » en dernier : quitter l'écran juste après ne perd plus rien.
- Favoris : concepts et sources CORTEX (bouton, filtre « Favoris seulement ») ; SCAN : case « Favoris » (liste sans terme de recherche).
- SAS : tri par lot (sélection multiple, classement ou corbeille réversible) ; aucune conversion par lot.
- FORGE : glisser-déposer des cartes entre colonnes et dans une colonne ; alternative clavier/tactile « Monter / Descendre » dans la fiche ; seules les cartes dont l'ordre change sont écrites.
- Body → PULSE : une séance liée à une routine Body peut être comptée comme occurrence (case explicite) : routine oui/non → créneau du jour ; quota hebdomadaire → séance de la semaine ; niveaux en minutes → niveau déduit de la durée ; autre unité → rien n'est inventé (validation dans PULSE). Un créneau déjà renseigné n'est jamais écrasé.
- NEXUS (T50) : accès de CORE désactivable par catégorie (réglage synchronisé) ; une catégorie désactivée est exclue de tout nouveau contexte, même cochée ; avertissement quand d'anciens contextes exportés la contenaient.
- Temps réel : un changement fait sur un autre appareil déclenche un PULL en moins d'une seconde environ (Supabase Realtime, simple signal ; la synchro reste la source de vérité). Sans réseau, rien ne change.
- Logo du pack V2 : marque dans l'en-tête, icônes d'application (standard, masquable, Apple) et favicon régénérées depuis `logo-mark.svg`.

## 0.6.0 — 8 décembre 2026 — Lot 5 (consolidation)
- Sauvegarde et restauration (Réglages → « Restaurer, exports CSV et Markdown ») : import d'un export JSON avec **aperçu avant toute écriture** — format et version vérifiés, empreinte SHA-256 contrôlée (fichier altéré refusé), erreurs ligne par ligne (identifiant invalide, type inconnu, contenu manquant, doublon), simulation chiffrée par type (à créer, identiques, à mettre à jour, en conflit, ignorés) et détail par objet.
- Deux modes : **Fusionner** (ajoute ce qui manque, garde la version actuelle en cas de différence) et **Restaurer** (remet la version de la sauvegarde sur les objets qui diffèrent). Aucun mode ne supprime ; un objet purgé n'est jamais ressuscité ; une relation dont une extrémité manque est isolée ; les références non résolues sont signalées. Réimporter le même fichier ne crée aucun doublon.
- Avant un import qui modifie des données existantes : export préalable proposé et confirmation exigée. Sur un compte déjà synchronisé, une différence avec une version plus récente du serveur devient un conflit à résoudre, jamais un écrasement.
- Restauration vers un autre compte : identifiants recalculés de façon déterministe (références internes réécrites), si bien qu'un second import reste sans doublon.
- Exports partiels : indicateurs PRISME, journal des événements ENGRAM et occurrences de routines en CSV (séparateur « ; », UTF-8, virgule décimale, aucune ligne pour un jour sans donnée) ; connaissances CORTEX en Markdown. Ils ne servent pas à restaurer.
- Pièces jointes : fichier joint à tout objet doté de liens (10 Mo au plus), conservé d'abord sur l'appareil (fonctionne hors ligne) puis envoyé dans un espace de stockage privé Supabase, cloisonné par compte ; empreinte vérifiée au téléchargement ; suppression du fichier distant avant la fiche. L'export JSON décrit les pièces jointes mais n'inclut pas les fichiers.
- Performances : écrans secondaires chargés à la demande (paquet initial 845 → 625 Ko, 189 Ko compressé) ; SAS paginé par 50 pensées ; écritures groupées lors d'un import (3 245 objets importés en ≈ 3,4 s, aperçu en ≈ 0,2 s dans le test navigateur).
- Accessibilité : audit axe-core (WCAG 2.1 A/AA) sur 11 écrans × 3 thèmes × 2 accents sans violation grave ; onglets CORTEX corrigés (attribut ARIA invalide) ; parcours de capture au clavier seul ; texte agrandi à 200 % sans débordement horizontal.
- Recette T01–T55 et UX-01–UX-16 consignée dans TEST_REPORT.md (statut honnête de chaque cas).

## 0.5.0 — 8 décembre 2026 — Lot 4 (mesure et supervision)
- PRISME : observatoire des six piliers (Cognition, Knowledge, Discipline, Business, Finance, Body) sans note globale ; indicateurs regroupés en résultats, régularité et capacités, avec valeur, période précédente comparable et couverture ; périodes 7/30/90/365 jours.
- Variables P0 du catalogue (COG01–03, KNO01–03/05, DIS01–03/05, BUS01/02/05, FIN01–03, BOD01–04) : **aucune n'est active par défaut**, la sélection recommandée est seulement signalée. Variables calculées depuis les données existantes (minutes de PLONGÉE, rappels CORTEX, preuves, taux de routines, épisodes de reprise, projets actifs), variables manuelles avec mesures datées (date future et valeurs hors échelle refusées), variables personnelles.
- Fiche indicateur : méthode, source, unité, graphique (aucune interpolation, jours sans donnée absents, cible en pointillé, lecture au survol), tableau source, mesures retirables, arrêt du suivi.
- Finance P0 : totaux mensuels en FCFA (revenus, dépenses, actifs, passifs), réel ou prévision, périmètre ; épargne nette, patrimoine net et taux d'épargne calculés, « À renseigner » si un total manque (jamais 0). Transactions détaillées : P1, non disponibles.
- Body P0 : séances (type, durée, exercices, séries, répétitions, charge, charge estimée), routine Body liée, progression par exercice ; aucun programme ni objectif imposé, le repos n'est pas un échec.
- Bilans hebdomadaire et mensuel : faits calculés de la période, obstacles, ajustements, trois décisions au plus ; une action n'est créée (en brouillon) que sur demande explicite ; brouillon ou validation. Bilan de cycle 90 jours : non disponible.
- CODEX : référentiel R01–R10 ; R03, R06–R09 sont des vues de la mémoire (compétences, objectifs, concepts et domaines, décisions, résultats) ; R01, R02, R04, R05 et R10 sont déclaratifs, avec reformulation versionnée et retrait. Les sept principes R10 du cahier des charges sont **proposés « À confirmer »** : rien n'est enregistré avant confirmation (reformulation possible) ou rejet.
- NEXUS (CORE LINK) : export d'un contexte (jour, semaine, objectif, notes, apprentissage, personnalisé) en Markdown + JSON avec consentement par catégorie (profil, finance et body exclus par défaut), données manquantes signalées, contrat de réponse ; copie et téléchargement. Import d'une réponse : analyse sans modification, texte libre conservable comme note, opérations destructives ou financières refusées, opérations inconnues isolées, références périmées signalées, application sélective en brouillon avec provenance CORE, import idempotent (aucun doublon au second import) ; historique consultable hors ligne.
- ENGRAM : journal des faits passés (sessions, actions terminées, décisions, pensées, preuves, rappels, mesures, occurrences, bilans, séances, jalons) filtrable par période, type et pilier, accès direct à un jour.
- Notifications push serveur : fonction Supabase `byk-notify` appelée toutes les 15 minutes par `pg_cron` ; rappels de routine à l'heure choisie, révisions dues, décisions à réexaminer, fin de journée, reprise en douceur ; heures de silence, plafond quotidien des rappels ordinaires, dédoublonnage par occurrence ; messages génériques sans contenu personnel ; aucune promesse d'heure exacte.
- Réglages → Rappels : état réel de l'appareil (pris en charge, permission, abonné), activation/désactivation par appareil, notification d'essai, catégories et heures (préférences synchronisées). Toutes les catégories sauf les routines à heure fixée sont désactivées par défaut.
- PULSE : heure de rappel en champ horaire. Navigation : ENGRAM, CODEX et NEXUS dans le rail et dans Plus ; SCAN étendu (indicateurs, mesures, principes, CODEX, échanges NEXUS).
- Corrections : tableau de réglages qui débordait à 700 px ; formulaires PRISME validés par l'application (messages en français) plutôt que par le navigateur.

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
