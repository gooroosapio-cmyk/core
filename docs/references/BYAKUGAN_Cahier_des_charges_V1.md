---
title: "BYAKUGAN — Cahier des charges fonctionnel"
subtitle: "Personal Neural OS | Référentiel de développement PWA"
version: "1.0"
date: "7 décembre 2026"
lang: fr-FR
---

# 01. Mandat et contrat produit

**Statut :** proposition de référence pour réalisation, à valider par le propriétaire. **Destinataires :** propriétaire du système et Claude, chargé de l'implémentation. **Usage :** personnel, privé, mono-utilisateur, multiappareil. **Produit :** PWA BYAKUGAN, déploiement prévu sur Vercel, stockage distant éventuellement Supabase. Ce document fixe les comportements attendus, pas les choix de bibliothèques, l'architecture de code, les composants graphiques ni la charte visuelle. Le design fera l'objet d'un document distinct.

## 1.1 Mission

BYAKUGAN est le centre de contrôle personnel du programme CORE. Il externalise la mémoire et les engagements, permet d'organiser et de consulter un réseau de connaissances, pensées et projets, puis relie ces éléments à des actions, routines, résultats et mesures. Il fonctionne sans IA pour les fonctions essentielles. CORE analyse et challenge le système, mais l'utilisateur décide.

**Promesse :** saisir une fois, retrouver facilement, comprendre les liens, agir sur une priorité, constater une évolution réelle. Un backup numérique de l'univers mental déclaré et documenté, non une copie biologique du cerveau ni une mesure de la valeur personnelle.

## 1.2 Contraintes issues du profil CORE

| Besoin déclaré ou contexte | Réponse obligatoire du produit |
|---|---|
| Pensées nombreuses difficiles à hiérarchiser ; réflexion parfois sans action | Capture structurée courte, boîte de tri, priorités limitées, conversion explicite en action |
| Préférence pour les formulaires et modèles | Modèles selon le type d'entrée ; champs facultatifs au deuxième niveau |
| Recherche de connaissances connectées, multidisciplinaires et applicables | Bibliothèque, graphe, parcours de compétence, rappel actif et preuves d'application |
| Besoin d'une vue d'ensemble et de progrès visibles | Panorama par pilier, objectifs SMART, historique, variables, séries et comparaison de périodes |
| Routines fragiles ; préférence pour défis, échéances et responsabilisation | Récurrences souples, engagements choisis, relances, mode reprise, bilan hebdomadaire |
| Attention déclarée autour de 10 à 30 minutes (à recalibrer) | Sessions courtes proposées, version minimale, interruption maîtrisée |
| Formation Master CCA, cinq ans d'expérience, expérience DAF | Capital initial déclaré ; compétences à vérifier plutôt que repartir de zéro |
| Intérêts : IA, finance d'entreprise et de marché, entrepreneuriat, agriculture et culture générale | Taxonomie initiale modifiable et apprentissage orienté vers des projets |
| Galaxy Z Fold7 ; besoin de fonctionnement hors ligne | Continuité de session entre fenêtres étroites/larges, consultation simultanée liste/détail, écriture locale |
| Six piliers, données physiques et financières incluses | Référentiel unifié, visibilité et permissions adaptées à la sensibilité |

Les traits de fonctionnement sont des déclarations et hypothèses de travail, non des diagnostics. Le rappel immédiat antérieurement évoqué (8/8) ne prouve pas une capacité générale de mémorisation. Aucune valeur initiale financière, physique ou cognitive non confirmée ne sera inventée. Les anciens projets sont des exercices d'apprentissage, pas des projets actifs par défaut.

## 1.3 Principes non négociables

- Une information possède un identifiant et une source de vérité ; les vues et totaux sont dérivés, pas ressaisis.
- Action avant administration : une priorité principale, deux secondaires au plus ; les routines prévues restent distinctes.
- Capture en quelques secondes ; aucun classement exhaustif obligatoire avant sauvegarde.
- Consultable sans assistant IA : recherche, navigation hiérarchique, relations, historique et calculs locaux.
- Distinction entre fait déclaré, mesure, source externe, hypothèse, recommandation et preuve. Toute modification importante est traçable.
- Progression mesurée par la régularité, les capacités et les résultats, séparément. Aucun score global de personne ou d'intelligence.
- Les interruptions, repos, données inconnues et actions minimales ne doivent pas être maquillés en réussite standard.
- Les données appartiennent à l'utilisateur : accès privé, export, restauration, suppression, choix des informations partagées avec CORE.
- L'application doit inciter à agir hors de l'application. Pas de fil infini, classement social, notifications culpabilisantes ou récompenses pour ouvrir l'application.

## 1.4 Définition du périmètre et de la priorité

Les codes utilisés dans tout le document : **P0** = première version opérationnelle ; **P1** = consolidation après mise en service ; **P2** = approfondissement optionnel. P0 inclut une cartographie simple et un mode consultatif réel : ne pas les reporter intégralement. Une fonctionnalité P1/P2 non livrée doit être signalée, pas simulée. Les exemples chiffrés sont fictifs, sauf éléments personnels explicitement déclarés.

P0 est utilisable sans compte distant après installation/initialisation réussie, avec sauvegarde et export locaux. La synchronisation distante est un lot P0 distinct à valider avant d'annoncer le mode multiappareil fiable. Les relances lorsque l'application est fermée dépendent des capacités et permissions disponibles ; prévoir un comportement de repli explicite. Aucun abonnement OpenAI supplémentaire n'est présumé.

## 1.5 Bases comportementales retenues

Externalisation cognitive (capturer sans encombrer la mémoire), cartes conceptuelles actives, rappel sans aide et apprentissage espacé, objectifs spécifiques, intentions « si-alors », suivi des progrès, répétition dans un contexte stable, continuité avec reprise. Les principes sont traduits en règles métier ; les intervalles, durées et seuils proposés sont des conventions à tester, non des normes scientifiques. SMART est une grille d'objectif ; projection mentale + obstacle + plan d'action sont privilégiés plutôt que des promesses non établies de PNL. BYAKUGAN n'est ni un dispositif de soin ni un diagnostic.

# 02. Architecture fonctionnelle et carte générale

## 2.1 Six piliers transversaux

| Code stable | Pilier | Contenu et finalité |
|---|---|---|
| COG | COGNITION | Attention, raisonnement, métacognition, modèles mentaux, expérimentation |
| KNO | KNOWLEDGE | Concepts, lecture, apprentissage, révisions, compétences |
| DIS | DISCIPLINE | Habitudes, concentration, engagements, reprises, organisation |
| BUS | BUSINESS | Opportunités, projets, production, vente, compétences professionnelles |
| FIN | FINANCE | Budget, épargne, flux, patrimoine, connaissance et risque financier |
| BOD | BODY | Activité, entraînement, récupération, sommeil, mesures choisies |

Un objet a un pilier principal facultatif au moment de la capture et plusieurs piliers associés ; les liens ne créent pas de copies. Les agrégats globaux dédupliquent par identifiant. La taxonomie intellectuelle domaine/sous-domaine est distincte des piliers. Un concept « biais de confirmation » peut relever de COG/KNO/FIN sans devenir trois concepts.

## 2.2 Six organes et deux modes

| Organe | Rôle | ACTIVE (agir) | PANORAMA (consulter) |
|---|---|---|---|
| PILOT | Commande et exécution | Prochaine action, sessions, bilan | Agenda, historique de journée |
| VISION | Direction et objectifs | Jalons et actions | Arbre vision-objectifs-projets-cibles |
| ATLAS | Capital intellectuel | Apprendre, réviser, appliquer | Bibliothèque, graphe, compétences |
| IDEAS | Pensées et décisions | Capturer, trier, décider | Tableau de pensée, dossiers, journal |
| RHYTHM | Discipline | Routines, défis, relances | Calendrier, séries, statistiques |
| EVOLUTION | Observation | Mesurer, clôturer, expérimenter | Profil, historique, variables, comparaisons |

CORE est une couche transversale (analyse, propositions, dialogue contextuel, export/import). NEURAL MEMORY est la mémoire commune. Une recherche universelle, une capture universelle, une boîte de réception et un état de synchronisation restent disponibles dans les deux modes. Les modes ne dupliquent aucune donnée et leur changement conserve la sélection et les brouillons.

## 2.3 Cartographie de circulation

| Entrée | Traitement | Destination et conséquence |
|---|---|---|
| Pensée brute | Capturer puis qualifier | IDEAS ; peut devenir question, concept, décision, projet ou rester archivée |
| Concept/source | Structurer puis activer la révision | ATLAS ; occurrences de révision, liens et preuve éventuelle |
| Vision/objectifs | Décomposer et engager | VISION → projet/jalon → action → PILOT |
| Routine/cible/défi | Définir cadence et règle | RHYTHM → occurrences dues → PILOT |
| Session/action accomplie | Enregistrer événement + résultat | Mémoire → historique, objectifs, séries, compétences à évaluer |
| Mesure/transaction | Enregistrer observation | EVOLUTION → variables, cibles, analyse |
| Décision | Consigner justification et réexamen | IDEAS → action éventuelle → résultat → réévaluation |
| Analyse CORE | Proposer changements sourcés | Boîte de propositions → validation → mutations explicites |
| Données externes | Importer, dédupliquer, confirmer | Mémoire → vues concernées ; provenance conservée |

Flux central : **Vision → objectifs → actions/routines → occurrences/événements → preuves/mesures → analyse → ajustement validé.** Boucle parallèle : **source → connaissance → révision → application → preuve de compétence → objectif.** Toute étape peut être consultée dans l'autre sens par ses relations.

## 2.4 Périmètre exclu

Pas de réseau social, marketplace, agent financier autonome, capture permanente de l'écran, surveillance invisible d'autres applications, diagnostic psychologique, gestion de mots de passe, comptabilité d'entreprise complète, coaching médical, reconnaissance automatique des pensées ou synchronisation supposée avec toute la mémoire ChatGPT. Les contenus externes ne sont pas importés sans action/permission. Pas d'IA obligatoire pour valider une action ou lire les données.

# 03. Mémoire personnelle : référentiels et initialisation

## 3.1 Référentiels CORE

R01 à R10 sont des vues structurées et éditables de la mémoire, pas dix bases parallèles. Chaque rubrique doit présenter la dernière information validée, son origine, sa date et les changements significatifs. Une donnée inconnue reste « à renseigner ».

| Référence | Contenu et alimentation |
|---|---|
| R01 Identité | Parcours, aspirations, valeurs et préférences ; profil et déclarations |
| R02 Cognition | Attention déclarée, résultats aux exercices, hypothèses de fonctionnement ; observations et tests comparables |
| R03 Compétences | Parcours, compétences, niveau revendiqué et niveau démontré ; preuves et évaluations |
| R04 Comportement | Habitudes, déclencheurs, obstacles, interruptions et reprises ; événements et bilans |
| R05 Finances | Situation initiale, objectifs, épargne, flux et patrimoine ; données financières privées |
| R06 Objectifs | Vision, objectifs actifs, suspendus et atteints ; VISION |
| R07 Connaissances | Domaines, concepts, sources, révisions et applications ; ATLAS |
| R08 Décisions | Choix, justification, hypothèses et réexamens ; IDEAS |
| R09 Résultats | Livrables, preuves, mesures, jalons et accomplissements ; EVOLUTION |
| R10 Principes | Règles personnelles, valeurs, principes de décision ; modifiables et versionnés |

Préremplissage R10 proposé, à confirmer : maîtriser ses réactions sans nier ses émotions ; répondre fermement au manque de respect ; distinguer pardon et rétablissement de la confiance ; privilégier les relations mutuellement bénéfiques ; construire quelque chose qui dépasse sa personne ; liberté financière ; décisions évaluées selon leurs conséquences à long terme.

## 3.2 Parcours de démarrage P0

1. Initialisation : choisir le nom d'usage, le fuseau Africa/Abidjan (modifiable), la devise XOF/FCFA, les préférences de confidentialité et la méthode de sauvegarde. Ne pas obliger à fournir d'informations sensibles.
2. Importer ou saisir le profil CORE minimal ; vérifier les déclarations proposées et marquer les éléments non confirmés. Ne pas imposer les dix référentiels complets avant d'utiliser l'outil.
3. Sélectionner les domaines de connaissance, au moins un objectif actif et une première action concrète ; l'utilisateur peut différer cette étape et commencer par une capture.
4. Proposer un premier protocole léger : rappel actif 10 min, production 25 min, bilan 3 min ; apprentissage ciblé 20 min en option. Aucun engagement n'est activé sans consentement.
5. Choisir les plages de disponibilité, jours de repos, préférences de rappel et première date de bilan. Enregistrer les valeurs initiales connues, sans générer de zéros fictifs.
6. Présenter PILOT et permettre immédiatement une capture, une action ou une révision. Proposer un export de sécurité. L'utilisateur peut revenir compléter le profil.

## 3.3 Cycle personnel proposé

Cycle de 90 jours, date de départ choisie (pas automatiquement le 7 décembre). J1–7 calibration et premières actions ; J8–30 stabilisation ; J31–60 consolidation ; J61–90 exploitation et bilan. Chaque phase est modifiable ; le système ne bloque pas un projet parce qu'une phase n'est pas terminée. Les progrès réels sont évalués lors des bilans, pas présumés à la fin d'une phase.

# 04. Catalogue des objets et des données

## 4.1 Convention commune

Chaque objet persistant possède au minimum : identifiant stable, type, titre ou libellé, dates de création et modification, version, statut métier, provenance, propriétaire, visibilité CORE (autorisée, restreinte, exclue), et état de synchronisation indépendant du statut métier. Les objets temporels ont une date effective, éventuellement une heure et un fuseau ; la date de saisie peut différer. Un événement antidaté porte cette indication. Les liens et pièces jointes sont identifiés ; champs optionnels non renseignés = inconnus, non zéro. Les exemples de champs ci-dessous constituent un dictionnaire fonctionnel, non un schéma de stockage imposé.

## 4.2 Entités centrales

| ID / objet | Champs métier essentiels et contraintes | Liens et multiplicité | Lot |
|---|---|---|---|
| O01 Profil | Nom, parcours, préférences, version, statut de validation | 1 utilisateur ; N faits/principes | P0 |
| O02 Fait personnel | Sujet, valeur, catégorie R, origine, date, validité, confiance descriptive | N par profil ; preuve/source facultative | P0 |
| O03 Pilier | Code, nom, ordre, état | 6 initiaux ; N objets classés | P0 |
| O04 Domaine/collection | Nom, parent, description, ordre | 0 ou 1 parent ; N objets ; pas de cycle hiérarchique | P0 |
| O05 Vision | Formulation, raison, horizon, projection, état | N objectifs | P0 |
| O06 Objectif | SMART, baseline, cible, unité, sens, date cible, critère, priorité, obstacle, plan si-alors, état | N jalons, projets, actions, cibles ; 0 ou 1 vision principale | P0 |
| O07 Jalon | Résultat attendu, date, poids optionnel, preuve requise, état | 1 objectif parent ; N actions | P0 |
| O08 Projet | Problème, résultat, périmètre, état, priorité, échéance, prochaine action | N actions ; N objectifs liés | P0 |
| O09 Action | Verbe + résultat, durée estimée, effort, priorité, dates, dépendance, preuve attendue | 0 ou 1 projet/jalon principal ; N liens ; 0..N tentatives | P0 |
| O10 Routine | Action, déclencheur, cadence, dates actives, niveaux minimum/standard/avancé, critère, rappel, politique de repos | 1..N versions de règle ; N occurrences | P0 |
| O11 Cible | Métrique, agrégation, unité, période, seuil/plage, direction | 1 indicateur ou type d'événement ; N périodes | P0 |
| O12 Défi | Intention, début/fin, critères, cadence, règles de repos, état | N routines/actions/cibles ; N périodes/occurrences | P0 |
| O13 Occurrence | Type (routine/révision/action planifiée/cible/bilan), origine, clé de période, échéance, niveau requis, statut, version de règle | 1 parent ; N événements de tentative ; 0 ou 1 validation active | P0 |
| O14 Événement | Type, date effective, durée/quantité facultative, contexte, origine, statut, note | N relations ; N mesures ; 0..N occurrences servies selon règles | P0 |
| O15 Session | Action ou activité, début/fin, pauses, durée effective, résultat, état | 0 ou 1 action principale ; événement de clôture | P0 |
| O16 Concept | Titre, définition, explication, exemple, source, tags, état, niveau de maîtrise, prochaine révision | N sources/questions/relations ; N évaluations | P0 |
| O17 Source | Type, titre, auteur, lien/référence, date, extrait/note, accès | N concepts, réflexions ; ne pas confondre source et vérité | P0 |
| O18 Question | Énoncé, réponse attendue, critères, type, version, état | 1 concept principal ; N tentatives | P0 |
| O19 Révision | Concept/question, échéance, tentative, réponse, résultat, date réelle, aide utilisée, intervalle | 1 occurrence ; N réponses si session groupée | P0 |
| O20 Compétence | Libellé, critères, niveau déclaré, niveau démontré, objectif, prérequis | N concepts/preuves/évaluations | P0 |
| O21 Évaluation | Cible évaluée, méthode, critères, résultat, date, évaluateur, preuve | 1 compétence/concept/exercice ; N preuves | P0 |
| O22 Pensée | Type (idée/question/réflexion/croyance), texte original, titre, synthèse, état, priorité | N liens ; 0..N conversions | P0 |
| O23 Décision | Problème, options, faits, hypothèses, choix, justification, risques, attendu, date de réexamen | N preuves, actions ; N réexamens | P0 |
| O24 Preuve | Description, type, date, référence/fichier facultatif, statut déclaré/vérifié, vérificateur | N objets soutenus ; ne compte qu'une fois globalement | P0 |
| O25 Relation | Source, cible, type, direction, justification, provenance, statut | 2 objets existants ; pas de doublon de même type/direction | P0 |
| O26 Variable | Nom, unité, nature, fréquence, méthode, direction, cible, sensibilité | N observations ; N objectifs/cibles | P0 |
| O27 Observation | Valeur, date effective, unité, méthode, contexte, statut, référence événement | 1 variable ; éventuellement 1 événement source | P0 |
| O28 Bilan | Période, faits, réussites, écarts, causes déclarées, décisions, prochaines priorités | N objectifs/routines/événements ; N propositions | P0 |
| O29 Relance | Origine, échéance, motif, canal, état, règle, dernière émission, report | 1 occurrence/action/objectif/bilan ; N tentatives | P0 |
| O30 Proposition CORE | Objet ciblé, changement proposé, justification, données utilisées, confiance qualitative, version de base, état | N objets ; décision humaine et trace d'application | P0 |
| O31 Lot d'échange | Direction, date, version du contexte, périmètre, consentement, statut, erreurs | N entrées/propositions ; aucune mutation implicite | P0 |
| O32 Pièce jointe | Nom, nature, taille, origine, disponibilité locale/distante, état | N objets référents ; suppression contrôlée | P1 (liens P0) |
| O33 Tableau d'idées | Titre, collection, positions/groupes sauvegardés | N cartes référençant des pensées/concepts | P1 (groupes simples P0) |
| O34 Expérience | Hypothèse, protocole, baseline, intervention, critères, période, conclusions | N variables/observations/événements | P1 |
| O35 Compte financier | Libellé, type, devise, solde initial daté, statut | N transactions/snapshots ; aucun secret bancaire | P1 |
| O36 Transaction | Date, type flux/transfert, montant, devise, catégorie, compte, référence | 1 compte, 2 pour transfert ; 0..N liens objectifs | P1 |
| O37 Snapshot patrimoine | Date, actifs, passifs, devises/conversion documentée, périmètre | N mesures ; pas de double comptage des soldes | P0 (saisie manuelle) |
| O38 Journal de modifications | Objet, opération, avant/après ou delta, date, origine, motif | N par objet ; accès contrôlé | P0 |
| O39 Paramètres | Fuseau, langue, devise, rappels, horaires, seuils, consentements, préférences | 1 profil ; historique des règles affectant les calculs | P0 |
| O40 Cycle | Dates, intention, phases, objectifs associés, bilan | N objectifs/bilans ; un cycle principal actif recommandé | P0 |

## 4.3 Statuts transversaux et cycle de vie

| Objet | États métier / transitions autorisées |
|---|---|
| Objectif/projet | Brouillon → actif → suspendu/réalisé/abandonné ; reprise depuis suspendu ; archivé conserve l'historique ; rouvrir avec motif |
| Action | À faire → planifiée/en cours → terminée ; bloquée, reportée, annulée ; réouverture journalisée |
| Routine/défi | Brouillon → actif → en pause/terminé/archivé ; changement de cadence = nouvelle version effective |
| Occurrence | À venir → due → accomplie standard/minimale/avancée, manquée, repos, protégée, annulée, inconnue ; pour les révisions : rattrapée par regroupement ou en consolidation ; report ou correction datés ; états définis au §08 |
| Concept | Capturé → à vérifier → validé/actif → archivé ; maîtrisé est un niveau, pas un statut d'existence |
| Pensée | Capturée → clarifiée → à explorer/à agir/différée/archivée ; conversion conserve l'original |
| Décision | À décider → prise → à réexaminer → confirmée/révisée/annulée |
| Preuve | Déclarée → vérifiée/rejetée ; invalidation d'une preuve recalcule les résultats dépendants |
| Proposition | Reçue → à examiner → acceptée/rejetée/modifiée ; appliquée ou en conflit ; annulation compensatrice possible |
| Session | Prête → en cours ↔ pause → terminée/abandonnée ; reprise après fermeture selon temps réellement observé |
| Synchronisation | Local seul → en attente → synchronisé ; erreur/réessai/conflit ; ces états ne changent jamais un accomplissement métier |

L'archivage retire l'objet des vues actives sans effacer ses relations ni résultats. La suppression logique ou définitive est distincte et peut nécessiter confirmation. En cas de référence active, proposer réaffectation, archivage ou suppression avec conséquences explicites. Ne pas supprimer automatiquement un objet cible simplement parce qu'un lien est supprimé.

# 05. Cartographie des relations et consultation universelle

## 5.1 Relations typées

| Type de relation | Direction métier | Effet / règle |
|---|---|---|
| APPARTIENT_À | Objet → domaine/pilier | Filtre et regroupement, aucun effet de progression |
| ENFANT_DE | Domaine/jalon/objectif → parent autorisé | Hiérarchie ; cycle interdit |
| CONTRIBUE_À | Action/routine/projet/événement → objectif | Contexte ; contribution quantitative seulement si une règle explicite existe |
| DÉCOMPOSE | Objectif/projet → action/jalon | Navigation et suivi ; pas de réussite implicite |
| DÉPEND_DE | Action/objectif/compétence → prérequis | Blocage explicite si prérequis obligatoire non satisfait ; cycles interdits |
| A_POUR_SOURCE | Concept/pensée/fait → source | Provenance, pas une validation automatique |
| EST_PRÉREQUIS_DE | Concept/compétence → concept/compétence | Arbre de parcours ; lien inverse affichable |
| EXPLIQUE / ILLUSTRE | Concept → concept/situation | Relation sémantique ; justification utile |
| EST_APPLIQUÉ_DANS | Concept/compétence → événement/projet | Application enregistrée ; preuve éventuelle |
| SOUTIENT / CONTREDIT | Source/preuve/pensée → hypothèse/décision/concept | Argumentation ; ne change pas automatiquement la vérité |
| INSPIRE | Source/concept/événement → pensée | Origine d'une idée |
| EST_PREUVE_DE | Preuve/évaluation → compétence/jalon/objectif | Mise à jour selon critère et statut de preuve |
| RÉALISE | Événement → occurrence/action | Validation selon quantité/critère ; déduplication |
| MESURE | Observation → variable | Agrégation selon unité/période |
| RÉEXAMINE | Bilan/décision → décision/objectif antérieur | Historique des changements |
| ASSOCIÉ_À | Objet → objet compatible | Lien libre, symétrique si déclaré ; aucun calcul |
| OBSERVÉ_AVEC | Variable → variable | Association statistique datée ; jamais une causalité |

Une relation porte un statut proposé/validé/rejeté et son auteur (utilisateur, règle, CORE, import). Les relations proposées ne modifient ni les scores ni les objectifs. Les liens inverses sont consultables sans créer un deuxième enregistrement. Fusionner deux concepts conserve les sources, alias, historique de révision et liens ; vérifier les doublons avant fusion.

## 5.2 Les six portes d'accès à la mémoire

- Recherche globale : titre, texte, alias et tags ; filtres type, pilier, domaine, période, statut et provenance ; résultats locaux immédiatement accessibles. Recherche sémantique facultative P2.
- Bibliothèque : arborescence modifiable, collections transversales et favoris. Un objet peut apparaître dans plusieurs collections.
- Graphe : nœuds de types différents ; ouvrir un nœud, voir ses relations typées, ajouter/retirer un lien ; commencer par voisinage direct, étendre à la demande ; filtres et retour au contexte. P0 : graphe simple ou voisinage relationnel navigable avec graphe visuel de base ; P1 : exploration étendue.
- Chronologie : événements, décisions, mesures et résultats datés ; ouverture du jour et du contexte ; vues par pilier/type.
- Vue contextuelle : chaque fiche expose ses relations entrantes/sortantes, source, preuves, événements, mesures et historique pertinents. Accès direct à la fiche liée puis retour sans perte de contexte.
- Comparaison : périodes, cibles, variables et références initiales ; conserver les unités et signaler données absentes. Les listes et graphiques sont issus des mêmes données.

Exigences CON-01 à CON-05 : créer une relation depuis les deux extrémités ; naviguer dans le sens inverse ; retrouver un concept via une idée liée ; retrouver l'action et la preuve depuis un objectif ; modifier une fiche et voir toutes les vues actualisées sans double saisie. Le graphe doit fonctionner hors ligne pour les données locales. Aucune classification automatique n'est obligatoire avant sauvegarde.

# 06. PILOT — Commande et exécution quotidienne

## 6.1 Contenu fonctionnel

PILOT est le point d'entrée par défaut. Présenter la date et le cycle, la prochaine action recommandée, une mission principale et jusqu'à deux secondaires, les occurrences dues, les révisions, les échéances proches, les séries pertinentes et un accès rapide à la capture. Les retards sont distingués des échéances futures. Un compte à rebours ou une relance n'est pas un critère de réussite.

## 6.2 Règles de priorisation PIL-01 à PIL-08

| ID | Comportement attendu | Lot |
|---|---|---|
| PIL-01 | Constituer les candidats à partir des actions ouvertes et objectifs actifs ; exclure actions annulées, bloquées, suspendues, achevées ou dépendances non satisfaites. | P0 |
| PIL-02 | L'utilisateur peut épingler une mission principale. Sinon : classer d'abord les engagements à échéance réelle et urgente, puis l'impact déclaré (fort/moyen/faible), échéance, priorité et durée compatible ; départager de façon stable. | P0 |
| PIL-03 | Prévoir une mission principale et au plus deux secondaires ; signaler séparément les routines obligatoires et révisions. Ne pas déplacer silencieusement une action fixée. | P0 |
| PIL-04 | Disponibilité et énergie facultatives : proposer des versions de 5, 10, 20 ou 25 min lorsque compatibles ; respecter les prérequis et la durée minimale du résultat. | P0 |
| PIL-05 | Démarrer, suspendre, reprendre, terminer ou abandonner une session ; permettre saisie manuelle et correction. Une durée écoulée n'est pas une preuve de résultat. | P0 |
| PIL-06 | À la clôture, enregistrer résultat, durée et preuve facultative ou obligatoire selon la règle ; une action partielle conserve son état et une prochaine étape. | P0 |
| PIL-07 | Une idée capturée pendant une session ne change ni le minuteur ni la mission ; proposer le tri après la session. | P0 |
| PIL-08 | Bilan de journée : engagements tenus, écarts, difficulté facultative, apprentissage, résultat, prochaine action. Ne pas imposer un journal narratif. | P0 |

Le classement reste transparent et modifiable. En cas de conflits (deux actions urgentes, temps insuffisant), afficher le compromis et demander un choix, sans promettre de tout terminer. Si aucune mission n'est active, proposer de définir une action concrète ou d'exécuter les révisions dues ; ne pas inventer de tâche. Une recommandation CORE récente peut apparaître avec sa date, mais ne remplace pas les règles locales.

## 6.3 Agenda et sessions

Vues jour/semaine/mois des échéances et occurrences ; déplacer une action ponctuelle modifie son échéance ou la date planifiée (distinctes). Pour une routine, déplacer une occurrence ne change pas la série entière ; modifier la cadence exige de préciser une date effective. Minuteur facultatif de concentration avec début, fin, pause, reprise ; si fermeture/veille, conserver l'heure de départ, reconstituer la durée et demander confirmation en cas de doute. Une session abandonnée reste un événement si l'utilisateur choisit de la conserver ; elle ne valide pas automatiquement une occurrence. P1 : planification par blocs et répartition hebdomadaire selon la disponibilité.

# 07. VISION — Objectifs, projets et cibles

## 7.1 Hiérarchie et création

Vision long terme (3–5 ans) → objectifs stratégiques (année) → objectifs de cycle (90 jours) → jalons/projets → actions. Ces horizons sont proposés, non obligatoires. Un objectif peut exister sans projet et une action indépendante peut être utile. La relation principale de rattachement facilite la navigation ; liens secondaires autorisés sans double comptage.

Formulaire objectif : titre précis, pourquoi, pilier, situation initiale datée, résultat/cible, unité ou critères qualitatifs, échéance, importance, ressources, projection de réussite, obstacle anticipé, intention si-alors, preuve attendue, fréquence de revue. Brouillon accepté avec champs partiels ; activation exige un critère de réussite et une première action ou un plan de préparation. L'utilisateur peut explicitement activer sans échéance pour une intention de long terme, affichée hors SMART complet.

## 7.2 Types de cibles et formules

| Type | Exemple | Calcul et cas particuliers |
|---|---|---|
| Croissance | 0 → 3 prototypes | (actuel - départ) / (cible - départ) × 100 ; afficher valeur réelle et barre bornée 0–100 ; recul/ dépassement explicites |
| Réduction | 180 → 60 min scrolling | (départ - actuel) / (départ - cible) × 100 ; même règle de borne visuelle |
| Seuil minimum | ≥ 120 min de focus/semaine | Somme des durées valides de la période / seuil ; zéro seuil interdit |
| Seuil maximum | ≤ 60 min de scrolling/jour | Comparaison de la valeur avec seuil ; ne pas déclarer succès quand aucune mesure |
| Plage | Maintenir une variable dans [a,b] | Dans/hors plage ; historique des mesures et taux sur jours renseignés |
| Cumul | 12 exercices appliqués dans un cycle | Somme ou nombre distinct des événements admissibles ; fenêtre et unité définies |
| Jalons | Trois étapes validées | N validés/N requis, ou poids fixés à l'avance dont somme = 100 ; ne pas modifier rétroactivement |
| Qualitatif | Présenter une solution à un client | Critère et preuve validés ; pas de pourcentage inventé |
| Maintien | Respecter un engagement sur plusieurs semaines | Nombre de périodes satisfaites / périodes éligibles ; repos et inconnus visibles |

Baseline égale à cible : utiliser un statut de maintien/atteinte, pas diviser par zéro. Baseline ou valeur absente : afficher « non mesurable ». Les objectifs basés sur un indicateur dérivé se recalculent après correction. Les valeurs financières conservent leur devise et leur date.

## 7.3 Règles fonctionnelles VIS-01 à VIS-08

| ID | Fonction | Lot |
|---|---|---|
| VIS-01 | Créer/éditer/archiver une vision, un objectif, un jalon ou un projet ; conserver versions et raisons de changement. | P0 |
| VIS-02 | Afficher résultat initial, actuel, cible, écart, délai restant, historique et provenance. | P0 |
| VIS-03 | Lier routines, cibles, actions et preuves ; différencier contribution symbolique et quantitative. | P0 |
| VIS-04 | Transformer une idée en projet brouillon, avec référence à l'idée originale ; activation explicite. | P0 |
| VIS-05 | Recommander au plus 3 projets prioritaires actifs ; autoriser dépassement motivé, sans fermer un projet de force. | P0 |
| VIS-06 | Terminer un jalon/objectifs sur preuve ou validation explicite ; réussite numérique seule ne valide pas un critère qualitatif. | P0 |
| VIS-07 | En cas d'échéance manquée : choisir prolonger, réduire, suspendre ou abandonner ; conserver cible et date antérieures. | P0 |
| VIS-08 | Revue stratégique par cycle : comparer progrès, ressources, pertinence et obstacles ; proposer une décision de poursuite. | P0 |

Exemple d'application : objectif « 3 prototypes financiers validés en 90 jours » ; un prototype testé vaut une unité, trois sessions de travail sur le même prototype ne valent pas trois unités. Les documents d'essai ne sont pas automatiquement des livrables validés.

# 08. RHYTHM — Routines, récurrences, défis et relances

## 8.1 Définition d'une routine

Titre, résultat attendu, pilier, lien objectif éventuel, fréquence, date de début et fin optionnelle, plage horaire facultative, déclencheur, durée/quantité minimale, standard et avancée, unité, règle de validation, jours de repos, rappel choisi, pause et politique de protection. L'utilisateur choisit si la version minimale compte dans sa continuité. Une routine sans règle d'accomplissement ne peut pas devenir active. Les niveaux ne s'appliquent pas artificiellement à une activité binaire : utiliser simplement oui/non.

## 8.2 Catalogue de récurrences

| Code | Type | Exemple | Règle de génération/évaluation |
|---|---|---|---|
| RC01 | Ponctuelle | Bilan le 31 décembre | Une occurrence avec date/heure éventuelle |
| RC02 | Quotidienne | 10 min rappel actif | Une occurrence par jour éligible |
| RC03 | Jours de semaine | Sport lun/mar/jeu/ven/sam | Une occurrence par jour sélectionné, autres = repos |
| RC04 | Plusieurs fois/jour | Deux séances focus | Occurrence par créneau ou index ; ne pas compter une session deux fois |
| RC05 | Quota par semaine | Trois sessions de production | Une cible hebdomadaire, événements distincts ; aucune obligation journalière fictive |
| RC06 | Hebdomadaire fixe | Audit CORE dimanche | Occurrence chaque semaine au jour choisi |
| RC07 | Mensuelle | Bilan financier le 30 | Jour fixe ; si inexistant choisir dernier jour du mois ou sauter, règle explicite |
| RC08 | Trimestrielle/annuelle | Revue stratégique | Date ou période choisie ; règle pour 29 février précisée |
| RC09 | Tous les N jours/semaines | Révision maintenance | Calcul depuis ancre définie, pas depuis ouverture de l'application |
| RC10 | Conditionnelle | Enregistrer décision importante | Déclenchement manuel ou règle documentée ; pas de pénalité si événement absent |
| RC11 | Intervalle après événement | Réévaluer après application | Échéance calculée depuis événement source ; pas de doublon si événement rejoué |
| RC12 | Échéances d'apprentissage | J+1,3,7,14,30 | Moteur ATLAS, indépendant du calendrier des routines |

Les semaines sont lundi–dimanche par défaut ; périodes mensuelles calendaires et fuseau du profil. Une date de fin est inclusive. Pour les fréquences d'un jour, changement de fuseau ne déplace pas rétroactivement l'identité de l'occurrence. L'heure exacte est optionnelle ; sans heure, due dans la journée locale. Générer de manière identique quelle que soit la fréquence d'ouverture, y compris après 30 jours d'absence ; clé métier stable = origine + version effective + période/créneau. Aucun doublon à la synchronisation.

## 8.3 États et validation des occurrences

| État | Sens | Effet sur statistiques |
|---|---|---|
| À venir | Pas encore dans fenêtre éligible | Aucun |
| Due | Fenêtre ouverte, non validée | Visible dans PILOT |
| Standard / avancée | Critère atteint | Accomplissement réel, compte dans série |
| Minimale | Minimum autorisé atteint | Affiché séparément ; compte dans série si réglage activé |
| Repos | Aucun engagement prévu | Hors dénominateur et ne rompt pas la continuité |
| Protégée | Pause exceptionnelle explicitement autorisée | Continuité protégée ; pas un accomplissement |
| Manquée | Fenêtre close, engagement confirmé non réalisé | Écart ; rompt la série d'accomplissement |
| Inconnue | Données insuffisantes, non renseigné après échéance | Ne pas traiter comme zéro ni réussite ; série non confirmée après ce point |
| Annulée | Engagement retiré pour motif explicite | Hors période éligible si annulation prospective ; historique visible |

Un retard n'est pas effacé automatiquement par un report. Une action reportée a une date d'origine et une nouvelle date ; pour une occurrence récurrente, le report doit préciser si elle reste liée à la période d'origine. Une occurrence due peut recevoir plusieurs événements partiels, mais une seule validation active. Une quantité agrégée est validée une fois le seuil atteint. L'utilisateur peut corriger une date ou un résultat en indiquant le motif ; recalcul des séries et totaux. Après échéance, une donnée non saisie est inconnue jusqu'à confirmation ; ne pas générer fictivement une absence d'activité.

## 8.4 Séries et taux

- Série individuelle : nombre d'occurrences éligibles consécutives réussies, comptées en occurrences pour les routines périodiques, en jours pour une routine quotidienne, en semaines pour un quota hebdomadaire. Une occurrence future/due ne casse pas une série. Repos et pause planifiée sautés. Protection maintient la continuité sans incrément de réussite. Inconnu suspend la confirmation ; manqué la rompt. Record = maximum historique recalculable.
- Série générale : nombre de jours éligibles consécutifs dont tous les engagements essentiels journaliers choisis sont validés au niveau requis. Les jours sans engagement sont repos, et un jour sans aucune donnée n'est pas un succès. Afficher séparément les protections. Ne pas mélanger les quotas hebdomadaires avec les obligations quotidiennes.
- Taux de réalisation réelle = occurrences standard + avancée + minimale autorisée, divisées par toutes les occurrences échues éligibles, y compris manquées, protégées et inconnues ; exclure repos et annulations prospectives. Afficher en complément taux standard, proportion inconnue et nombre de protections ; si dénominateur nul, non applicable. Cette définition prudente évite de gonfler les résultats par absence de saisie. Variante sur seules données connues clairement libellée.
- Les séries sont dérivées de l'historique, jamais un compteur modifiable indépendamment. Une correction rétroactive peut les modifier ; expliquer pourquoi. Aucune réinitialisation ne supprime les accomplissements passés.

## 8.5 Cibles, défis et récupération

Cible : période, mesure, agrégation (somme, nombre distinct, moyenne, dernier point, seuil), sens, valeur cible, règle de données manquantes. Un quota hebdomadaire peut être atteint en trois sessions le même jour si le critère l'autorise ; sinon exiger jours distincts. Défi : date de début/fin, engagements, critère final, pause autorisée, bilan. Ne pas prolonger automatiquement un défi terminé. Un même événement peut satisfaire une routine et une cible, mais il ne doit être compté qu'une fois dans chaque agrégat et une fois dans les agrégats globaux de même nature.

Mode reprise : à partir de deux jours éligibles d'engagements essentiels manqués/inconnus (seuil modifiable), proposer un bilan court. À partir de plusieurs jours (initialement 7), présenter un programme allégé : réaffirmer l'objectif, identifier obstacle, une action de 5 min, plafonner les retards du jour, réorganiser le reste avec accord. Aucun effacement des retards. Ne pas confondre pause planifiée et décrochage. Mesurer délai entre écart confirmé et premier engagement réalisé, selon dates effectives.

## 8.6 Relances et discipline

| ID | Déclenchement | Action proposée / garde-fou |
|---|---|---|
| RLY01 | Routine due, rappel choisi | Rappel, lancer, reporter ou désactiver |
| RLY02 | Mission principale non commencée à heure choisie | Première étape minimale, replanification |
| RLY03 | Révisions dues | Ouvrir la file et proposer une session courte |
| RLY04 | Fin de journée, engagements restants | Rappel unique facultatif ; ne pas émettre si tous accomplis |
| RLY05 | Deux jours de décrochage | Bilan court, sans culpabilisation |
| RLY06 | Sept jours de décrochage | Mode reprise ; accord requis avant replanification |
| RLY07 | Jalon/objectif proche de l'échéance | Écart, action et choix de révision |
| RLY08 | Bilan périodique dû | Ouvrir bilan avec données préremplies |
| RLY09 | Décision à réexaminer | Ouvrir justification et résultat attendu |
| RLY10 | Synchronisation en erreur prolongée | Prévenir de la sauvegarde non distante ; proposer export/réessai |
| RLY11 | Objectif/défi accompli | Confirmation factuelle unique ; bilan optionnel |

Préférences : plages de silence, rappels explicitement programmés, canal disponible, désactivation par type, report, plafond ordinaire de 2/jour initial (hors rappels explicitement choisis). Dédupliquer par occurrence et canal. Relance supprimée si action accomplie, annulée ou en pause. En cas d'absence d'autorisation ou impossibilité d'exécuter lorsque la PWA est fermée, afficher l'état et les échéances à la prochaine ouverture ; ne pas promettre une alerte à heure exacte. Rythme de relance modifiable ; pas de pénalité pour avoir refusé les notifications.

# 09. ATLAS — Apprendre, mémoriser, connecter, appliquer

## 9.1 Bibliothèque initiale modifiable

| Domaine | Sous-domaines proposés |
|---|---|
| Intelligence artificielle | LLM, prompts, agents, automatisation, données, évaluation |
| Finance | Entreprise, contrôle de gestion, comptabilité, marchés, risque, investissement (éducation) |
| Cognition et psychologie | Attention, mémoire, raisonnement, biais, habitudes, métacognition |
| Entrepreneuriat | Business models, stratégie, marketing, vente, produit, innovation |
| Sciences/culture générale | Histoire, économie, sciences, technologie, agriculture |
| Autres | Domaine libre et collections de lecture/formation |

Aucun concept factuel n'est marqué acquis automatiquement. Prévoir une source « Sapiens » à importer si l'utilisateur le souhaite ; statut lecture inconnu tant que non saisi. Gemini, Coursera, ReadEra, Samsung Notes et autres sources peuvent être enregistrés par lien ou import manuel. ChatGPT/IA est une provenance à contrôler, pas une référence infaillible.

## 9.2 Fiche et parcours d'acquisition

Capture concept : titre obligatoire, définition personnelle facultative à la capture, source/lien, domaine facultatif. À la validation : définition claire, source ou mention « non vérifiée », au moins une question de rappel avec correction et critère (ou saisie d'une question plus tard avant activation des révisions). Ajouter explication, exemples, limites, contre-exemples, relations, application personnelle, compétence et objectif. Conserver texte original et reformulations. Ajouter alias et synonymes ; détecter doublons probables et proposer fusion, sans fusion automatique. Chaque fiche est éditable, consultable, archivable, partageable par export autorisé.

Parcours : capturé → compris/reformulé → rappel → connecté → application → critique/transmission. Les étapes peuvent se chevaucher ; afficher preuves par dimension et non supposer une hiérarchie absolue. La carte n'est pas une preuve de maîtrise.

## 9.3 Référentiel de maîtrise

| Niveau | Preuve minimale proposée |
|---|---|
| N0 Capturé | Entrée existante, pas de preuve de compréhension |
| N1 Compris | Reformulation personnelle satisfaisant les critères |
| N2 Retenu | Rappel correct sans aide, à distance de l'acquisition (au moins J+1) |
| N3 Connecté | Expliquer au moins une relation pertinente et validée |
| N4 Appliqué | Exercice de transfert ou application concrète vérifiée |
| N5 Maîtrisé | Rappel durable + application + explication critique/transmission démontrés |

Les niveaux sont conventionnels. Conserver évaluations séparées, date et preuve ; un niveau déclaré et démontré peuvent différer. Une révision ratée déclenche un besoin de consolidation, pas l'effacement d'une compétence ou d'une preuve d'application. Si preuve invalidée, recalculer le niveau démontré et expliquer la différence. N5 ne prouve pas une expertise générale.

## 9.4 Moteur de révisions (AT-REV)

1. J0 = date locale de validation du concept pour l'apprentissage, distincte de la capture. Créer cinq jalons de révision à J+1, J+3, J+7, J+14, J+30 en jours calendaires. Une fiche capturée non validée ne crée pas d'échéance.
2. À chaque ouverture, afficher révisions dues et anciennes, regroupables par concept/domaine. Poser question avant correction ; autoriser réponse libre, autoévaluation avec critères, quiz ou exercice. Réponse avec aide est identifiée séparément. L'IA peut proposer une correction quand connectée, jamais une note irrévocable.
3. Résultat : correct sans aide, correct hésitant, partiel, incorrect, non évalué. Enregistrer tentative, durée facultative, résultat et date. Correct/hésitant valide le jalon travaillé ; partiel/incorrect crée une révision de consolidation le lendemain et maintient le jalon non acquis. Non évalué n'est pas une réussite.
4. Les jalons futurs restent ancrés à J0 ; une consolidation ne remplace pas automatiquement les futurs jalons. Si plusieurs jalons du même concept sont dus après absence, une séance traite le jalon échu le plus récent ; les anciens sont marqués rattrapés par regroupement (non comptés comme réussites distinctes) ou conservés si utilisateur le souhaite. Conserver l'historique de retards. Une consolidation et un jalon le même jour peuvent être traités ensemble, avec une seule tentative de rappel comptée dans les statistiques.
5. Après J+30 réussi, proposer maintenance J+60 puis J+90 (dates depuis J0 si encore futures ; sinon prochaine date après un intervalle approprié choisi, par défaut 30 jours). Une consolidation échouée reste prioritaire. P1 : ajuster intervalles futurs selon résultats, sans réécrire l'historique ; toute règle modifiée est versionnée.
6. Plafond initial de travail : 10 à 20 min ou 10 concepts/jour, réglable. En cas d'accumulation, traiter d'abord consolidation et anciens dus selon priorité, distribuer le reste sans simuler leur validation. Proposer de limiter les nouvelles acquisitions.
7. Archiver/suspendre une fiche arrête les futures relances ; réactivation propose une nouvelle échéance ou reprise du cycle. Une modification majeure de la définition ou correction crée une version et peut déclencher une révision supplémentaire après confirmation.

Exemple : concept activé lundi 7 décembre 2026 → échéances 8, 10, 14, 21 décembre, puis 6 janvier 2027. Échec le 10 → consolidation le 11 ; jalon du 14 conservé. Si absent jusqu'au 22, le jalon du 21 peut être traité en une séance, sans inventer trois réponses correctes.

## 9.5 Compétences et applications

Une compétence possède un résultat attendu, prérequis, critères vérifiables, autoévaluation facultative, niveau démontré et preuves. Créer des parcours liés aux objectifs ; consulter les lacunes et sélectionner une prochaine notion ou pratique. Exemple : automatisation financière = structuration de données, principes financiers, appels à une IA, construction de workflow, tests et sécurité. Le parcours professionnel justifie une évaluation ciblée des acquis, pas une attribution automatique du niveau avancé.

Une application concrète peut être un exercice, une explication, une décision documentée, un livrable ou une expérimentation. Enregistrer le concept utilisé, situation, démarche, résultat, preuve et retour. Le nombre de connaissances appliquées sur une période compte les concepts distincts associés à une application validée, non le nombre de clics.

## 9.6 Exigences de consultation

P0 : création/recherche de concept et source, dossiers, tags, relations, graphe local simple, fiche avec historique, révisions, évaluations, compétences et preuves. P1 : carte globale filtrée, chemin entre deux concepts, parcours et lacunes détaillés, import de notes, génération assistée d'exercices. P2 : recherche sémantique et suggestions de connexions basées sur le corpus, validation humaine avant publication.

# 10. IDEAS — Pensées, idées, décisions

## 10.1 Formulaires de capture

| Type de capture | Minimum immédiat | Enrichissement ultérieur |
|---|---|---|
| Idée | Titre ou texte | Problème, opportunité, utilité, effort, priorité, liens, prochaine étape |
| Réflexion | Texte ou titre | Contexte, raisonnement, faits/hypothèses, conclusion, contradiction |
| Question | Énoncé | Pourquoi, domaine, sources à consulter, critère de réponse |
| Croyance/hypothèse | Formulation | Arguments pour/contre, confiance qualitative, test, date de révision |
| Concept | Titre | Fiche ATLAS, sources et révisions |
| Décision | Problème ou titre | Options, critères, choix, justification, risque, réexamen |
| Activité/résultat | Type et libellé | Date, durée/quantité, objectif, preuve, variable |
| Mesure | Variable et valeur/unité | Date, source, contexte, validité |
| Source/document | Titre ou référence | Auteur, lien, note, concepts liés |

La capture générique propose ces types sans obliger à choisir un domaine. Sauvegarder un brouillon même incomplet si contenu non vide. La boîte de réception regroupe les éléments non clarifiés ; trier individuellement ou par lot, convertir avec un lien vers l'origine, différer avec date facultative, archiver, supprimer avec confirmation si nécessaire. Les brouillons ne génèrent pas de tâches, révisions ni scores.

## 10.2 Organisation des idées

P0 : dossiers et collections, tags, états (à explorer, à agir, différé, archivé), groupes de cartes, ordre manuel, relation libre et typée, recherche et filtre, tableau de tri. P1 : tableau de pensée avec placement libre, regroupement, sauvegarde de positions, ouverture d'une carte et inspecteur de liens. Les cartes sont des références aux objets ; déplacer une carte ne duplique pas la note. Retirer une carte d'un tableau ne supprime pas l'objet. Prévoir un mode de réorganisation rapide hors ligne. CORE peut suggérer clusters, synthèse et connexions ; conserver la pensée originale et demander validation avant reclassement majeur.

## 10.3 Journal de décision

Fiche : question, date, contexte, options, critères, faits sourcés, hypothèses, degré de confiance descriptif, risques, conséquences court/long terme, décision retenue, attendu, action, date de réexamen et résultat observé. Lors du réexamen, comparer attendu/réel, qualité du processus et résultat ; noter ce qui était connu à l'époque. Ne pas écraser le raisonnement initial. Une décision financière reste enregistrable sans exécution automatique. Les décisions prises peuvent être révisées avec un nouveau choix lié ; archiver les décisions sans supprimer leurs effets historiques.

# 11. EVOLUTION — Observatoire des six piliers

## 11.1 Principes de mesure

EVOLUTION consolide des observations datées, des événements, des preuves, des objectifs et des bilans. Toute mesure a une unité, une méthode, une période et une provenance. Une variable peut être saisie manuellement, calculée à partir d'événements ou importée ; ne pas mélanger ces sources sans règle. Une mesure inconnue reste vide. Les graphiques montrent valeurs réelles, référence, cible, période et couverture des données ; les comparaisons portent sur des fenêtres comparables. L'utilisateur choisit les indicateurs actifs. La même observation ne peut être comptée deux fois, même si elle relève de plusieurs piliers.

## 11.2 Catalogue initial des variables

| Code / pilier | Variable | Source et fréquence | Agrégation / lecture | Lot |
|---|---|---|---|---|
| COG01 | Focus effectif (min) | Sessions confirmées, quotidien | Somme durée hors pauses | P0 |
| COG02 | Performance à exercice comparable | Évaluation, ponctuel | Correct/total + méthode ; séries comparables seulement | P0 |
| COG03 | Énergie déclarée (1–5) | Check-in facultatif, quotidien | Moyenne et couverture ; non clinique | P0 |
| COG04 | Délai de démarrage (min) | Heure prévue et réelle, par action | Médiane des délais ; exclure non planifiées | P1 |
| COG05 | Calibrage de confiance | Confiance avant réponse et exactitude | Écart confiance/résultat sur tests comparables | P1 |
| KNO01 | Rétention sans aide (%) | Tentatives évaluées, par période | Correct sans aide / tentatives évaluées ; N affiché | P0 |
| KNO02 | Concepts appliqués (nombre) | Applications validées, hebdo | Concepts distincts reliés à preuve | P0 |
| KNO03 | Révisions dues et effectuées | Occurrences, quotidien | Accomplies à temps, tardives, en retard, regroupées | P0 |
| KNO04 | Concepts par niveau | Évaluations datées | Distribution des niveaux démontrés | P0 |
| KNO05 | Temps d'apprentissage (min) | Sessions, hebdo | Somme, séparée du temps de production | P0 |
| DIS01 | Taux d'engagements (%) | Routines/occurrences, quotidien | Règle §08 ; couverture et repos visibles | P0 |
| DIS02 | Délai de reprise (jours) | Écart confirmé → reprise | Médiane des épisodes terminés ; en cours séparé | P0 |
| DIS03 | Scrolling (min) | Saisie/import choisi, quotidien | Somme ou mesure journalière unique | P0 |
| DIS04 | Série active/record | Occurrences | Calcul §08 ; jours/occurrences distincts | P0 |
| DIS05 | Projets prioritaires actifs | État des projets | Nombre à date | P0 |
| BUS01 | Livrables validés | Preuve et événement, hebdo | Nombre distinct d'identifiants | P0 |
| BUS02 | Revenus professionnels encaissés (FCFA) | Mesures/transactions, mensuel | Somme encaissée ; distinct du facturé | P0 |
| BUS03 | Taux de finalisation | Actions/projets, par période | Terminés parmi cohorte définie ; annulés distincts | P1 |
| BUS04 | Prospects, échanges, offres | Événements distincts, hebdo | Compte par type ; pas de CRM complexe | P1 |
| BUS05 | Temps de production (min) | Sessions, quotidien | Somme ; chevauchements signalés | P0 |
| FIN01 | Épargne nette (FCFA) | Saisie ou flux, mensuel | Entrées - sorties hors transferts internes ; périmètre défini | P0 |
| FIN02 | Patrimoine net (FCFA) | Snapshot, mensuel | Actifs - passifs à même date, devise harmonisée | P0 |
| FIN03 | Revenus/dépenses (FCFA) | Totaux manuels, mensuel | Flux externes par période ; pas de double comptage | P0 |
| FIN04 | Dépenses par catégorie | Transactions, mensuel | Somme par catégorie ; remboursement identifié | P1 |
| FIN05 | Taux d'épargne (%) | Flux documentés | Épargne nette / revenus si revenus positifs ; sinon N/A | P1 |
| BOD01 | Régularité sportive (%) | Occurrences prévues/réalisées | Réalisées / échues éligibles ; repos exclus | P0 |
| BOD02 | Performance physique | Séance, exercice, charge, reps ou durée | Comparer même exercice/unité/conditions | P0 |
| BOD03 | Poids (kg) | Mesure datée, libre | Dernière valeur et moyenne mobile facultative | P0 |
| BOD04 | Sommeil (h) | Saisie, quotidien facultatif | Durée déclarée ; jour attribué au réveil | P0 |
| BOD05 | Récupération déclarée | Check-in, facultatif | Distribution ordinale ; non clinique | P1 |

Sélection initiale recommandée : COG01/02, KNO01/02, DIS01/02, BUS01/02, FIN01/02, BOD01/02. Les autres variables sont disponibles mais non imposées. Pour la première semaine, suivre aussi énergie et scrolling si l'utilisateur le souhaite, afin d'explorer la friction de démarrage. Les variables financières peuvent être renseignées chaque mois, non chaque jour. Les données historiques anciennes ne sont pas prises comme mesures actuelles.

## 11.3 Journal de vie, bilans et consultation

- Vue jour : événements, sessions, décisions, idées, notions, mesures, occurrences et preuves, classables par heure/type/pilier ; état de couverture. Modifier une entrée depuis le journal répercute tous les calculs. Les occurrences futures ne sont pas présentées comme événements passés.
- Vue période : aujourd'hui, 7/30/90/365 jours et intervalle personnalisé ; comparaison avec période précédente de même durée ou référence de cycle ; dates locales clairement affichées. Un calendrier distingue réalisé, minimum, repos, protégé, manqué et inconnu, avec accès aux journées.
- Bilan quotidien : engagements, résultats, obstacles et prochaine action ; saisie rapide, facultative pour mesures contextuelles. Bilan hebdo : faits, objectifs, régularité, acquisitions, applications, projets et décisions ; trois décisions maximum proposées, modifications à valider. Bilan mensuel : finances, variables, objectifs, routines à ajuster. Bilan de cycle : comparaison au départ, réalisations, hypothèses confirmées/infirmées, choix du prochain cycle.
- Profil : consulter R01–R10 et leurs changements. CORE ne déduit pas automatiquement un trait stable à partir d'un seul événement.

## 11.4 Volets finance et body

P0 Finance : saisir les totaux de flux par période et snapshots d'actifs/passifs avec périmètre et devise ; afficher épargne, patrimoine, cibles et historique ; distinguer prévision et réel. Si une transaction détaillée est ultérieurement importée, ne pas additionner un total manuel et les transactions qu'il couvre : choisir la source faisant autorité pour la période. P1 : comptes manuels, transactions, catégories, transferts internes (deux mouvements liés, neutres au consolidé), rapprochement et export ; aucun accès bancaire automatique ni ordre d'investissement. Revenus professionnels et financiers peuvent désigner le même flux : un événement référencé dans deux piliers n'est pas deux encaissements. Les estimations et conversions de devises doivent être identifiées.

P0 Body : enregistrer une séance (type, date, exercices, séries, répétitions, charge estimée ou mesurée, durée, notes facultatives), relier au programme/routine, afficher progression d'un même exercice, poids et sommeil si souhaité. Programme de musculation historique proposé lun/mar/jeu/ven/sam à confirmer avant activation ; ne pas imposer l'ancien objectif de poids. Les jours de repos ne sont pas des échecs. Une charge approximative est identifiée comme telle. Aucun diagnostic, prescription automatique ni incitation à poursuivre malgré douleur ou maladie. P1 : programmes réutilisables, historique détaillé, import de données d'activité choisi.

# 12. NEURAL ANALYTICS — Corrélations et expérimentation

## 12.1 Modèle de corrélation

P0 : graphique d'une variable et comparaison de deux séries datées ; l'utilisateur sélectionne période, fréquence, unité et référence. P1 : laboratoire de corrélations avec matrice filtrable, nuage de points, nombre de paires, proportion manquante, période, coefficient et note d'interprétation. Ne pas ajouter automatiquement des liens de causalité dans le graphe intellectuel. Les valeurs ordinales doivent être traitées comme telles ; préférer un rang (Spearman) lorsque justifié, Pearson pour association linéaire quantitative. Ne pas calculer de coefficient si variance nulle ou nombre de paires insuffisant.

| Hypothèse à examiner | X | Y | Alignement |
|---|---|---|---|
| Sommeil et concentration | BOD04 | COG01 | Nuit attribuée au jour de réveil |
| Énergie et engagement | COG03 | DIS01 | Même jour, seulement données appariées |
| Scrolling et production | DIS03 | BUS05 | Même jour ; tenir compte du temps disponible |
| Taille d'action et réussite | Durée estimée | Occurrence validée | Par action comparable |
| Multiplication de projets et finalisation | DIS05 | BUS03 | Par semaine comparable |
| Révisions et rétention | KNO03 | KNO01 | Par concept et jalon ; ne pas mélanger difficulté/intervalle |
| Pratique et maîtrise | KNO02 | KNO04 | Par concept ou compétence et période |
| Activité et énergie | BOD01/événement | COG03 | Même jour ou lendemain, préciser le décalage |
| Échéances et démarrage | Date/heure prévue | COG04 | Par action, distinguer urgence et importance |

Règles : seuil exploratoire initial 30 paires pour coefficient publié (convention prudente, non preuve statistique) ; en dessous montrer données et tendance descriptive seulement. Afficher données manquantes, unités, méthode, période, décalage, couverture et éventuelles valeurs extrêmes. Ne pas remplacer les manquants par zéro. Signaler tendance temporelle, autocorrélation, biais de sélection, variables confondantes, comparaisons multiples ; aucun diagnostic ni prédiction certaine. Ne pas faire de recommandations sensibles sur une corrélation seule. L'utilisateur peut enregistrer une hypothèse, la rejeter ou créer une expérience.

## 12.2 Expérience personnelle P1

Objet expérience : question, hypothèse, référence de départ, intervention choisie, dates, critère principal, mesures secondaires, conditions à noter, règle d'arrêt, conclusion et décision. Exemple : observer 7 jours habituels, puis tester 14 jours sans réseaux sociaux avant la première session de production ; comparer délai de démarrage et minutes de production, en notant disponibilité et jours atypiques. L'avant/après ne prouve pas la causalité ; des périodes alternées et comparables peuvent améliorer l'observation. Ne pas imposer des expérimentations physiques, financières ou de santé risquées. Toute règle nouvelle reste une proposition jusqu'à validation.

# 13. Cartographie exhaustive des occurrences et interactions

## 13.1 Registre des événements métier

Chaque ligne décrit une mutation ou un événement fonctionnel, et ses conséquences déterministes. Les suggestions IA ne sont jamais des conséquences obligatoires. Les événements peuvent être créés hors ligne, puis synchronisés sans rejouer leurs effets deux fois. « Actualiser » signifie recalculer les vues dérivées à partir de données valides, pas créer un second total manuel. Les événements techniques internes, les détails de stockage et les composants visuels sont hors périmètre.

| Code | Déclencheur / occurrence | Donnée créée ou modifiée | Effets et destination | Lot |
|---|---|---|---|---|
| E01 | Initialisation profil | Profil, préférences | R01–R10, PILOT ; aucun faux historique | P0 |
| E02 | Fait personnel confirmé | Fait versionné | Profil, contexte CORE autorisé | P0 |
| E03 | Principe modifié | R10, historique | Contextualisation des futures décisions | P0 |
| E04 | Vision créée/éditée | Vision | Arbre VISION | P0 |
| E05 | Objectif activé | Objectif, baseline/cible | VISION, revues, candidats PILOT | P0 |
| E06 | Objectif révisé/suspendu | Nouvelle version, motif | Replanifier futur avec accord ; historique intact | P0 |
| E07 | Objectif atteint/abandonné | État, preuve ou motif | Bilan, clôturer rappels, historique | P0 |
| E08 | Projet créé/activé | Projet, liens | VISION, prochain pas ; pas d'action inventée | P0 |
| E09 | Projet suspendu/terminé | État et résultat | Exclure candidats, proposer traitement actions restantes | P0 |
| E10 | Jalon créé/validé | Jalon et preuve | Progression objectif si critère satisfait | P0 |
| E11 | Action créée/planifiée | Action, date | PILOT, agenda, dépendances | P0 |
| E12 | Action épinglée | Priorité du jour | Réordonner sans modifier échéance | P0 |
| E13 | Session démarrée | Session active | Chronomètre/état en cours | P0 |
| E14 | Pause/reprise de session | Intervalles | Durée effective recalculée | P0 |
| E15 | Session terminée | Session, événement, durée | Focus/apprentissage/production selon catégorie | P0 |
| E16 | Action accomplie | Événement, résultat, lien | Action close ; preuve, cible et objectif si admissibles | P0 |
| E17 | Action partielle/abandonnée | Événement et motif | Reste ouverte/abandonnée selon choix ; pas de réussite | P0 |
| E18 | Action reportée/bloquée | État, date/motif | PILOT actualisé ; retard initial visible | P0 |
| E19 | Routine activée | Règle versionnée | Génération occurrences et rappels | P0 |
| E20 | Nouvelle période éligible | Occurrence stable | Agenda, PILOT, statut due à date | P0 |
| E21 | Routine accomplie | Événement et validation | Série, taux, cible, journal, objectif lié | P0 |
| E22 | Routine minimale/partielle | Quantité, niveau | Validation minimum si autorisée, sinon partiel | P0 |
| E23 | Routine manquée/inconnue | État occurrence | Série, taux, reprise éventuelle | P0 |
| E24 | Repos/protection | Pause autorisée datée | Continuité et taux selon §08 | P0 |
| E25 | Cadence modifiée | Version effective | Nouvelles occurrences ; anciennes préservées | P0 |
| E26 | Routine suspendue | Pause/date | Stop futur et relances concernées | P0 |
| E27 | Cible/défi activé | Règles et période | RHYTHM, progression | P0 |
| E28 | Période de cible clôturée | Évaluation | Historique, quota atteint/non atteint/inconnu | P0 |
| E29 | Défi terminé | État, bilan | Résultat et relances clôturées | P0 |
| E30 | Capture pensée | Entrée brute | Boîte de réception, recherche ; aucune mission | P0 |
| E31 | Pensée qualifiée | État, tags/liens | IDEAS, bibliothèque si liée | P0 |
| E32 | Pensée convertie | Nouvel objet + lien | Objectif/projet/action/concept brouillon ; original intact | P0 |
| E33 | Pensée différée/archivée | État/date | Retrait vues actives, rappel si choisi | P0 |
| E34 | Source enregistrée | Source | ATLAS, liens possibles | P0 |
| E35 | Concept capturé | Concept provisoire | Bibliothèque et boîte de tri | P0 |
| E36 | Concept activé | J0 et questions | Cinq jalons de révision | P0 |
| E37 | Révision due | Occurrence | File de rappel actif | P0 |
| E38 | Réponse correcte | Tentative/évaluation | Jalons, rétention, prochaine échéance | P0 |
| E39 | Réponse partielle/incorrecte | Tentative | Consolidation rapprochée, historique | P0 |
| E40 | Révision rattrapée/regroupée | Liens et états | Pas de succès multiplié ; retards conservés | P0 |
| E41 | Concept corrigé/archivé | Version/état | Révision proposée ou arrêt futur | P0 |
| E42 | Application d'un concept | Événement, preuve | ATLAS, compétence, objectif, KNO02 | P0 |
| E43 | Compétence évaluée | Évaluation | Niveau démontré et critères | P0 |
| E44 | Relation ajoutée/validée | Lien typé | Graphe, fiches réciproques | P0 |
| E45 | Relation rejetée/retirée | État/suppression lien | Graphe actualisé ; données intactes | P0 |
| E46 | Décision prise | Décision et justification | Journal, actions liées, réexamen programmé | P0 |
| E47 | Décision réexaminée | Résultat et nouveau choix éventuel | Historique, bilan, hypothèses | P0 |
| E48 | Mesure enregistrée | Observation | Variable, cible, graphique, journal | P0 |
| E49 | Séance sportive enregistrée | Événement et détails | BODY, routine si compatible, performance | P0 |
| E50 | Flux/patrimoine enregistré | Observation/snapshot | FIN, cibles et historique | P0 |
| E51 | Transaction/transfert | Transaction(s) liées | Solde et flux consolidés ; neutraliser transfert | P1 |
| E52 | Preuve ajoutée/vérifiée | Preuve, statut | Recalcul critères dépendants | P0 |
| E53 | Preuve invalidée | État et motif | Réviser niveau/objectif ; garder trace | P0 |
| E54 | Bilan dû | Occurrence bilan | Rappel et faits préremplis | P0 |
| E55 | Bilan terminé | Bilan, choix | Historique et propositions ; aucune mutation implicite | P0 |
| E56 | Décrochage détecté | État dérivé | Proposition reprise sans effacer retards | P0 |
| E57 | Reprise acceptée | Plan versionné | Prochain pas minimal, redistribution autorisée | P0 |
| E58 | Expérience lancée/clôturée | Expérience, conclusion | Variables, bilan, proposition de règle | P1 |
| E59 | Relance émise/reportée | État relance | Déduplication, prochaine fenêtre | P0 |
| E60 | Relance désactivée | Préférence | Stop canal/type ; échéance toujours consultable | P0 |
| E61 | Export/paquet CORE généré | Lot + consentement | Fichier ou texte ; aucun changement métier | P0 |
| E62 | Réponse CORE importée | Lot, propositions | Validation humaine, erreurs isolées | P0 |
| E63 | Proposition acceptée | Décision, mutation ciblée | Appliquer une fois, journaliser, recalculer | P0 |
| E64 | Proposition rejetée/conflit | État, motif | Aucun changement des données cibles | P0 |
| E65 | Donnée corrigée | Nouvelle version ou événement correctif | Recalcul de toutes vues et séries dépendantes | P0 |
| E66 | Doublon fusionné | Objet canonique, alias, liens | Références remappées ; éviter double comptage | P0 |
| E67 | Objet archivé/supprimé | État, motif, politique | Références traitées ; suppression propagée | P0 |
| E68 | Sauvegarde/export complet | Fichier, date, couverture | Aucun effet métier ; disponibilité vérifiable | P0 |
| E69 | Import/restauration | Lot, correspondances | Aperçu, validation, déduplication, recalcul | P0 |
| E70 | Retour réseau | État de synchronisation | Envoi/récupération, pas de double validation | P0 |
| E71 | Conflit multiappareil | Versions et résolution | Fusion sûre ou choix explicite ; historique | P0 |
| E72 | Changement fuseau/paramètres | Préférence versionnée | Futur selon nouvelle règle ; historique stable | P0 |
| E73 | Modification confidentialité | Consentement versionné | Retirer de futurs exports CORE ; avertir sur exports passés | P0 |
| E74 | Cycle démarré/clôturé | Cycle et bilan | Phase, objectifs associés, référence | P0 |

## 13.2 Matrice d'interactions entre organes

| Événement de départ | PILOT | VISION | ATLAS | IDEAS | RHYTHM | EVOLUTION |
|---|---|---|---|---|---|---|
| Objectif créé | Prochain pas | Fiche/arbre | Compétences liées | Origine/obstacles | Routines liées | Baseline/cible |
| Action achevée | Retrait de la file | Progression sur critère | Application si lien | Décision liée | Occurrence si admissible | Événement/preuve |
| Concept activé | Révisions dues | Objectif associé | Fiche/J0 | Pensée source | Pas de routine dupliquée | Historique acquisition |
| Révision terminée | File actualisée | Cible si liée | Tentative/échéance | — | Série apprentissage si règle | Rétention |
| Idée capturée | Capture terminée | Aucun projet implicite | Liens éventuels | Boîte de tri | — | Chronologie |
| Idée convertie | Action après activation | Projet/objectif brouillon | Concept si choisi | Original conservé | — | Trace de conversion |
| Routine accomplie | Occurrence validée | Contribution liée | Révision si même événement compatible | — | Série/cible | Historique/mesure |
| Mesure saisie | Cible du jour si liée | Écart à cible | — | Contexte facultatif | Quota si admissible | Graphique/observation |
| Décision réexaminée | Actions proposées | Objectifs à revoir | Concept appliqué éventuel | Journal | Règle proposée | Bilan |
| Bilan validé | Prochaines priorités | Revue | Acquis/lacunes | Réflexions | Ajustements proposés | Rapport/version |
| Correction/suppression | File recalculée | Progression recalculée | Preuves/révisions vérifiées | Historique | Séries recalculées | Indicateurs corrigés |

Un tiret signifie aucun effet obligatoire. Les liens facultatifs exigent une règle ou un choix. Exemple : une session de lecture ne doit pas valider automatiquement une session de production ni un rappel actif ; il faut identifier les segments et critères distincts.

# 14. CORE LINK — Supervision et échanges avec ChatGPT

## 14.1 Rôle et indépendance

CORE est archiviste, analyste, enseignant, stratège et superviseur. BYAKUGAN possède les données et calcule les règles essentielles. CORE peut suggérer un classement, une relation, une question de rappel, une action, un bilan, un ajustement de routine, une hypothèse ou une expérimentation. Il ne modifie pas automatiquement un objectif, une croyance, un fait personnel ou un résultat. Toute recommandation cite les données utilisées, distingue faits/hypothèses, date son contexte et indique les incertitudes. Aucune action financière, suppression définitive, partage de données sensibles ou décision importante n'est déléguée par défaut.

## 14.2 Échange initial P0 (sans API obligatoire)

1. Choisir un type de contexte : briefing quotidien, bilan hebdomadaire, analyse d'un objectif, synthèse de notes, apprentissage, profil complet autorisé ou période personnalisée.
2. Prévisualiser le périmètre et exclure données sensibles/objets non autorisés. Par défaut, données financières et physiques détaillées restent exclues jusqu'à consentement explicite. Préférer résumés utiles et références plutôt que tout exporter.
3. Générer un texte lisible et un paquet structuré portable comprenant version, date de génération, fuseau, période, identifiants, versions, sources, objectifs, événements, indicateurs, données manquantes et question posée. Possibilité de copier ou enregistrer pour transmettre au projet CENTRE DE COMMANDE.
4. Recevoir de CORE une réponse structurée et l'importer par texte/fichier. Prévisualiser : éléments reconnus, inconnus, erreurs, doublons, changements, références obsolètes et informations sensibles. Un texte libre peut être conservé comme note sans mutation.
5. Accepter/rejeter/modifier chaque proposition ou un lot explicitement sélectionné ; vérifier versions et cibles ; appliquer uniquement les modifications autorisées, enregistrer provenance et journal. Un import identique ne doit pas produire de doublon.
6. Les résultats du calcul local restent prioritaires sur les chiffres non justifiés d'un texte IA. Si une proposition référence des données périmées, demander réexamen, pas écrasement.

## 14.3 Contrat fonctionnel d'échange pour Claude et CORE

| Bloc sortant | Contenu minimal |
|---|---|
| Métadonnées | version de format, identifiant de paquet, date, fuseau, période, type de demande |
| Contexte | profil autorisé, six piliers, objectifs et règles actives, préférences de travail |
| Données pertinentes | objets avec identifiant/version, événements/mesures, preuves, synthèses calculées, données inconnues |
| Question | intention explicite et périmètre, limites, décision attendue |
| Consentement | catégories incluses/exclues, portée du partage |

| Bloc entrant | Contenu minimal |
|---|---|
| Métadonnées | identifiant paquet d'origine, version de format, date, identifiant réponse |
| Synthèse | faits observés (références), hypothèses, limites et recommandation |
| Propositions | identifiant unique, type d'opération, objet ciblé ou création, version de base, valeurs proposées, justification, références, priorité |
| Validation | état initial à examiner ; aucune proposition importée n'est déjà appliquée |

Opérations autorisées en P0 : créer concept/pensée/action/objectif brouillon, proposer relation, proposer question/routine/ajustement, ajouter note d'analyse, créer bilan provisoire, demander une clarification ou proposer évaluation. Les opérations destructrices et les modifications financières directes sont refusées par le protocole. Toute opération inconnue est isolée et signalée. P1/P2 : API IA optionnelle avec le même contrat fonctionnel, permissions granulaires et contexte choisi. Une intégration API n'a pas automatiquement accès à la mémoire du projet ChatGPT ; éventuelle connexion MCP dépend de la disponibilité et des droits réels. Le pont manuel reste toujours disponible.

## 14.4 Rapport hebdomadaire CORE

Structure attendue : période et couverture ; 3 faits notables maximum ; résultats et écart aux objectifs ; régularité et reprises ; connaissances retenues/appliquées ; temps de réflexion/apprentissage et production ; hypothèses (distinctes des faits) ; trois décisions proposées au maximum. L'utilisateur peut enregistrer, commenter et transformer une proposition en action. Le rapport reste consultable hors ligne une fois importé. Si les données sont insuffisantes, CORE demande une information ciblée au lieu de conclure.

# 15. Hors ligne, synchronisation et maîtrise des données

## 15.1 Contrat PWA

Après première installation et chargement complet, la PWA doit permettre l'ouverture hors ligne, la consultation des données disponibles, la capture, les éditions, l'exécution des routines/actions, les révisions, la recherche locale, le graphe local, le calcul des séries et des indicateurs, le bilan et l'export local. Une première connexion peut être nécessaire pour installation, authentification distante et récupération des données. La disponibilité des fichiers externes non téléchargés, l'IA et la synchronisation réseau n'est pas garantie hors ligne. La PWA ne doit pas bloquer l'écriture locale parce que le réseau échoue. Montrer les états réels : hors ligne, changements en attente, synchronisé à telle date, erreur, conflit, sauvegarde jamais effectuée. Ne pas annoncer « synchronisé » avant confirmation.

## 15.2 Matrice des fonctionnalités

| Fonction | Hors ligne | En ligne | Condition / repli |
|---|---|---|---|
| Lire/modifier objets locaux | Oui | Oui | Écriture locale d'abord |
| Occurrences, séries, révisions | Oui | Oui | Calcul à date locale ; rattrapage à l'ouverture |
| Recherche et graphe | Oui | Oui | Corpus local ; fichiers distants signalés |
| Minuteur, bilan, graphiques | Oui | Oui | Reprise après fermeture et validation durée |
| Export/import local | Oui | Oui | Format versionné et aperçu |
| Rappel visible dans app | Oui | Oui | À l'ouverture et pendant usage |
| Notification app fermée | Selon capacités | Selon capacités | Permission, restrictions navigateur/système ; ne pas promettre exactitude |
| Synchronisation multiappareil | Non | Oui si configurée | File persistante ; reprise à l'ouverture/retour réseau |
| CORE LINK manuel | Préparer/importer localement | Oui | Transmission ChatGPT externe nécessite connexion |
| Nouvelle analyse IA distante | Non | Optionnelle | Dernière analyse importée consultable |
| Pièce jointe non téléchargée | Non | Oui si disponible | Indiquer absence ; ne pas afficher comme téléchargée |

## 15.3 Règles de synchronisation SYN-01 à SYN-10

| ID | Cas | Résultat attendu |
|---|---|---|
| SYN-01 | Création hors ligne | Objet immédiatement utilisable, file en attente persistante après fermeture normale |
| SYN-02 | Retour réseau ou ouverture | Envoyer opérations en attente et récupérer les changements autorisés ; reprise si interruption |
| SYN-03 | Même opération reçue plusieurs fois | Une seule application grâce à identifiant stable ; séries et totaux identiques |
| SYN-04 | Deux événements indépendants | Conserver les deux sauf doublon métier démontré ; ne pas écraser par date |
| SYN-05 | Deux modifications de champs compatibles | Fusion sûre, journaliser ; ne pas fusionner aveuglément chiffres ou états |
| SYN-06 | Même champ modifié différemment | Conserver versions et proposer résolution ; aucune perte silencieuse |
| SYN-07 | Même occurrence accomplie sur deux appareils | Une validation active ; événements de preuve distincts vérifiés, aucune double contribution |
| SYN-08 | Suppression sur un appareil | Propager la suppression ; empêcher réapparition par copie ancienne ; conflit explicite si modification concurrente |
| SYN-09 | Erreur de réseau/authentification/quota | Conserver changements locaux ; expliquer erreur, réessai et export possibles |
| SYN-10 | Nouvel appareil ou restauration | Import/récupération complète autorisée, vérification et recalcul ; restaurer sans créer de doublon |

Supabase est une option pour la persistance distante ; Vercel est le déploiement retenu. Claude choisit les modalités d'implémentation, mais doit satisfaire ces comportements. Le stockage navigateur peut être effacé par le système ou l'utilisateur ; signaler le risque, vérifier la persistance disponible, encourager sauvegarde distante/export régulier. L'application n'est pas une sauvegarde garantie tant qu'une copie indépendante n'a pas été vérifiée. Les rappels et synchronisations en arrière-plan ne sont pas supposés universels.

## 15.4 Portabilité, confidentialité et historique

- Export complet versionné, lisible par machine, avec entités, relations, occurrences, événements, mesures, préférences, versions et statut des pièces jointes ; export tabulaire des variables/événements et export lisible des connaissances. Un export partiel est explicitement étiqueté. Proposer sauvegarde locale indépendante avant import destructif.
- Import : aperçu, validation format, erreurs ligne par ligne, simulation des créations/mises à jour/conflits, choix fusion ou restauration ; ne pas écraser une base sans confirmation. Les références non résolues sont isolées, pas inventées. Tester restauration sur base vide, puis sur base existante.
- Authentification et accès privé lorsque données distantes activées. Accès local et accès IA distincts. Aucun secret, mot de passe, identifiant bancaire ou clé API dans le profil, dans un export CORE ou dans des données publiques. Claude doit prévoir protection adéquate des accès, données locales et distantes et sauvegardes ; la présence d'un verrou d'interface seule ne garantit pas le chiffrement.
- Supprimer données sensibles et leurs références selon choix ; expliquer limites de rétention de sauvegardes et des fichiers déjà transmis à un tiers. Les journaux ne doivent pas retenir un contenu sensible supprimé définitivement. Suppression logique et purge définitive distinctes ; pas de restauration après purge confirmée, sauf copie externe détenue par l'utilisateur.
- Aucun suivi caché des applications, aucun envoi de toutes les données à l'IA par défaut, aucun partage public. L'utilisateur peut continuer en local si service distant indisponible.

# 16. Expérience fonctionnelle Fold7 (sans design)

La PWA doit s'adapter à la fenêtre réellement disponible, non supposer un appareil ou une posture détectable. Sur écran étroit, une tâche à la fois ; sur écran large, consultation simultanée liste/détail ou contexte/résultat lorsque possible. Les exigences concernent les usages, pas l'apparence.

| Contexte | Comportement obligatoire P0 |
|---|---|
| Écran fermé / fenêtre étroite | PILOT, capture structurée, occurrence, révision et action accessibles en parcours court |
| Écran déplié / fenêtre large | Liste et fiche sélectionnée consultables simultanément ; objectif et actions, concept et relations, graphique et données |
| Pliage/dépliage/rotation | Conserver route, objet sélectionné, brouillon, session et position utile ; pas de duplication |
| Écran partagé avec autre application | Adapter la fenêtre, conserver les saisies ; pas d'accès implicite aux données de l'autre application |
| Retour depuis autre application | Reprendre brouillon ou session ; import/coller volontaire |
| Fermeture/réouverture | Restaurer état persistant et brouillons sauvegardés ; état de sync visible |
| Ordinateur | Même compte/base si synchronisés ; mêmes objets et fonctions de consultation |
| Connexion perdue pendant une saisie | Enregistrer localement ; avertir seulement pour fonctions réseau |

P0 : accès rapide à capture, recherche, sélection ACTIVE/PANORAMA et état réseau ; toutes les fonctions essentielles doivent être accessibles dans les deux tailles. P1 : tableaux d'idées avancés, graphes étendus, comparaison simultanée enrichie. L'interface graphique, les couleurs, les polices, les icônes, les animations et les maquettes seront définies séparément.

# 17. Parcours et scénarios bout en bout

## 17.1 Une journée typique

Matin : ouvrir PILOT, consulter mission et révisions, choisir disponibilité facultative, démarrer un rappel actif. Après 10 minutes, enregistrer les réponses ; ATLAS actualise les échéances, RHYTHM valide l'engagement si critère atteint et EVOLUTION actualise la rétention. Pendant une session de production de 25 minutes, capturer une nouvelle idée en quelques secondes, sans changer de priorité. À la clôture, saisir résultat et preuve ; VISION actualise le jalon seulement si critère satisfait. Après une séance sportive prévue, enregistrer l'activité une fois. Le soir, bilan rapide avec faits préremplis et prochaine action. Aucun écran ne demande de ressaisir ces résultats.

## 17.2 Scénarios de référence

| Cas | Séquence et résultat attendu |
|---|---|
| S01 Apprendre avec Gemini | Copier une notion, saisir source IA, sauvegarder concept provisoire, vérifier/reformuler, créer question, activer J0 ; révisions et liens consultables |
| S02 Organiser dix idées | Capturer par type, trier après session, regrouper et relier ; activer au plus une idée pertinente en projet après décision ; autres différées/archivées |
| S03 Appliquer une connaissance | Ouvrir concept, créer action liée, produire résultat, joindre preuve, évaluer compétence ; une preuve nourrit plusieurs vues sans multiplication de résultats |
| S04 Créer objectif SMART | Définir baseline/cible/date, obstacle/plan, jalons, première action ; progression calculée selon unités ; revue à échéance |
| S05 Routines sport et finance | Sport 5 jours/sem, repos autres jours ; revue finance mensuelle ; aucune obligation financière quotidienne fictive |
| S06 Manque de temps | 15 min disponibles : proposer version minimale compatible et une action ; ne pas marquer standard si minimum seul |
| S07 Sept jours sans ouvrir | Occurrences et échéances reconstituées ; inconnues distinctes des échecs ; mode reprise et rattrapage plafonné avec accord |
| S08 Plusieurs jours sans Internet | Capturer, réviser, accomplir et mesurer ; rouvrir hors ligne ; réseau rétabli, synchroniser une fois ; graphiques identiques |
| S09 Deux appareils | Modifier même objectif différemment ; préserver versions, résoudre ; deux actions différentes conservées |
| S10 Correction tardive | Corriger séance datée, invalider preuve si nécessaire ; recalcul série, cible, historique ; trace de correction |
| S11 Corrélation personnelle | Sélection sommeil/focus, vérifier couverture ; données insuffisantes = pas de coefficient ; hypothèse à tester, aucune causalité déclarée |
| S12 Dialogue CORE | Export bilan autorisé, analyse ChatGPT, importer propositions, refuser une modification et accepter une autre ; seules acceptées appliquées |
| S13 Consultation panoramique | Partir d'objectif, remonter au concept puis source et décision, retrouver événement et preuve ; retour au contexte initial |
| S14 Perte appareil | Restaurer sauvegarde sur nouvel appareil ; vérifier comptes d'objets, relations, occurrences, séries et mesures ; signaler données non sauvegardées |
| S15 Changement d'ambition | Suspendre objectif, garder historique, activer nouveau projet avec première action ; revoir routines concernées explicitement |
| S16 Pas d'IA | Créer et consulter concept, calculer révisions, routines, objectifs et séries sans service IA ; dernier rapport disponible localement |

# 18. Règles de validation et recette fonctionnelle

Les tests sont des critères de recette à exécuter sur prototype réel, non des résultats déjà obtenus. Les tests P0 doivent passer avant l'annonce d'une version opérationnelle. Pour chaque test, conserver état initial, action, résultat réel, preuve et statut. Ne pas remplacer les tests par une démonstration de données fictives.

| ID | Étant donné / action | Résultat vérifiable |
|---|---|---|
| T01 | Profil vide, démarrer sans compléter R01–R10 | Capture et PILOT accessibles ; valeurs inconnues visibles |
| T02 | Créer une idée minimale hors ligne | Sauvegardée, retrouvable après fermeture ; pas de tâche automatique |
| T03 | Convertir l'idée en projet | Projet brouillon, original et relation conservés |
| T04 | Lier concept, idée, objectif et preuve | Navigation dans les deux sens ; une seule entrée par objet |
| T05 | Créer deux concepts synonymes et fusionner | Alias, sources, liens, historique conservés ; pas de double révision future |
| T06 | Créer objectif 0→3, 1 résultat validé | 33,33 % ; trois sessions sur le même résultat ne valent pas trois résultats |
| T07 | Objectif réduction 180→60, actuel 120 | 50 % ; données absentes = non mesurable |
| T08 | Baseline égale à cible | Pas de division par zéro ; statut de maintien/atteinte |
| T09 | Objectif qualitatif sans preuve | Aucun pourcentage fictif ; état non validé |
| T10 | Trois actions candidates, une bloquée | Bloquée exclue de recommandation ; priorité modifiable |
| T11 | Capture pendant minuteur | Session maintenue, idée disponible dans tri |
| T12 | Pause puis fermeture/réouverture | Durée effective correcte après confirmation ; pas de validation implicite |
| T13 | Routine quotidienne du 7 au 9 déc. | Trois occurrences uniques ; ouvrir plusieurs fois ne les duplique pas |
| T14 | Routine sport 5 jours, mercredi repos | Repos hors dénominateur et sans rupture de série |
| T15 | Deux créneaux quotidiens, un seul événement | Un seul créneau validé sauf règle explicite de quantité |
| T16 | Quota 3/sem, 3 événements distincts | Quota atteint ; aucune pénalité journalière inventée |
| T17 | Récurrence le 31, février sans 31 | Dernier jour ou saut selon règle choisie, déterministe |
| T18 | Modifier cadence avec date future | Anciennes occurrences inchangées ; nouvelles conformes |
| T19 | Minimum 5 min atteint, standard 20 min | Niveau minimal explicite ; série selon réglage, taux standard distinct |
| T20 | Deux réussites, repos, protection, réussite | Trois réussites ; continuité protégée, repos exclus, protection visible |
| T21 | Occurrence inconnue puis confirmée manquée | Aucun faux succès ; série rompue, taux recalculé |
| T22 | Corriger manquée en réalisée avec motif | Historique correction et record recalculés |
| T23 | Routine en pause / accomplie | Relance supprimée ; préférence et état respectés |
| T24 | Notifications refusées | Fonctions essentielles intactes ; rappels visibles dans app |
| T25 | Concept J0 = 7 déc. 2026 | Dates 8/10/14/21 déc., 6 janv. 2027 |
| T26 | Échec J+3 | Consolidation J+1 après tentative, jalon J+7 préservé |
| T27 | Réponse avec aide | Identifiée ; pas de rappel correct sans aide |
| T28 | Absence jusqu'après plusieurs jalons | Rattrapage groupé, une seule tentative statistique, retards visibles |
| T29 | Concept archivé | Pas de nouvelles échéances actives ; historique intact |
| T30 | Invalider preuve de compétence | Recalcul niveau démontré, conservation des autres preuves |
| T31 | Variable non saisie | Graphique avec donnée absente ; pas de zéro artificiel |
| T32 | Même session reliée à plusieurs piliers | Totaux globaux dédupliqués ; filtres retrouvent session |
| T33 | Snapshot actifs 100 000, passifs 30 000 FCFA | Patrimoine 70 000 FCFA ; pas de somme des snapshots |
| T34 | Une mesure corrigée après bilan | Graphiques et calculs actualisés ; version du bilan conservée |
| T35 | Sept jours inconnus/manqués | Mode reprise proposé ; rien effacé sans choix |
| T36 | Export CORE avec FIN exclu | Aucune donnée FIN restreinte dans contexte ni détails indirects non autorisés |
| T37 | Import réponse contenant opération inconnue | Erreur isolée ; aucune mutation implicite |
| T38 | Accepter une proposition, rejeter une autre | Seule acceptée appliquée ; import répété sans doublon |
| T39 | Proposition avec ancienne version de base | Conflit, choix explicite ; pas d'écrasement |
| T40 | Hors ligne après installation, créer 5 entrées | Entrées accessibles après rechargement/fermeture normale |
| T41 | Reconnecter avec interruption au milieu | Reprise, aucune duplication ni perte silencieuse |
| T42 | Même occurrence validée sur deux appareils | Une validation ; indicateur sans double comptage |
| T43 | Deux modifications contradictoires | Conserver versions ; résoudre sans perte silencieuse |
| T44 | Supprimer objet sur un appareil, copie ancienne en attente | Pas de résurrection ; conflit signalé si nécessaire |
| T45 | Export complet puis restauration sur base vide | Comptes d'objets et relations concordants ; séries/indicateurs identiques |
| T46 | Importer deux fois même sauvegarde | Pas de doublon ; erreurs et conflits visibles |
| T47 | Replier/déplier pendant capture ou session | Brouillon, sélection, temps et état conservés |
| T48 | Passage en écran partagé / largeur réduite | Fonctions essentielles accessibles ; aucun contenu bloqué |
| T49 | Service IA indisponible | Règles, recherche, révisions, objectifs, routines et export fonctionnent |
| T50 | Désactiver accès CORE à une catégorie | Exclusion des nouveaux paquets ; avertissement sur anciens exports |
| T51 | Changer fuseau après données anciennes | Identités d'occurrences et dates historiques préservées |
| T52 | 20 paires de mesures, puis variable constante | P1 : coefficient non publié, limites explicites |
| T53 | Transfert interne entre deux comptes | P1 : soldes modifiés, flux consolidé neutre |
| T54 | Retirer carte d'un tableau de pensée | P1 : objet source et relations conservés |
| T55 | Revue de cycle avec objectif suspendu | Historique et cible initiale conservés ; pas d'échec fictif |

## 18.1 Critères d'usage personnel (à mesurer après mise en service)

Capture simple ≤ 10 secondes ; prochaine action identifiable ≤ 5 secondes ; administration quotidienne ≤ 10 minutes hors apprentissage/action ; zéro double saisie obligatoire ; sauvegarde/restauration effectivement testées ; utilisation hors ligne sur Fold7 vérifiée. Cibles d'essai sur 30 jours : ≥ 80 % des jours éligibles avec engagement réel, ≥ 85 % des révisions échues traitées (distinguer correct/incorrect et retard), augmentation des livrables et applications par rapport à référence. Ces seuils sont des hypothèses de pilotage, ajustables ; pas de jugement de personne. Mesurer aussi taux d'abandon, délai de reprise et temps réel consacré à l'administration. Si l'outil augmente la dispersion, réduire fonctionnalités visibles et charge de saisie.

# 19. Séquence de réalisation et contrat de livraison Claude

Le but est de rendre utilisable le plus tôt possible la PWA, sans attendre la fin des fonctions avancées. Les lots ci-dessous sont ordonnés par dépendance. Chaque lot doit être testable et préserver les données réelles déjà saisies. Les choix techniques et le design sont confiés à Claude et à une conversation ultérieure respectivement.

| Lot | Contenu | Porte de sortie |
|---|---|---|
| L0 Socle | Initialisation, mémoire commune, objets/relations, capture, export/import, état local, navigation fonctionnelle | Créer/retrouver/éditer hors ligne après installation ; restauration testée |
| L1 Action | PILOT, VISION, objectifs, actions/sessions, routines, cibles, occurrences, séries, bilans | Priorité et exécution quotidienne utilisables ; règles de récurrence vérifiées |
| L2 Savoir et pensée | ATLAS, sources, questions, révisions, compétences, IDEAS, liens, recherche et graphe simple | Capturer, classer, réviser et retrouver un acquis via son contexte |
| L3 Panorama | EVOLUTION, profil R01–R10, variables des six piliers, historique, graphiques, bilans et CORE LINK manuel | Voir progression et générer/importer contexte CORE sans mutation implicite |
| L4 Continuité | Synchronisation distante si retenue, résolution conflits, accès privé, relances disponibles, recette Fold7 et export final | Tests multiappareils, sauvegardes et restauration réussis ; limites signalées |
| L5 Consolidation P1 | Tableaux d'idées avancés, corrélations, expériences, transactions, pièces jointes et parcours enrichis | Tests correspondants et aucun recul sur P0 |
| L6 Option P2 | IA intégrée, recherche sémantique, imports et connexions externes | Consentement, coûts, droits et qualité vérifiés ; indépendance locale maintenue |

L0–L3 forment le noyau personnel utilisable progressivement ; L4 termine la V1 synchronisée. Ne pas confondre disponibilité d'un prototype avec fiabilité multiappareil. Les fonctions P1/P2 doivent rester dans le backlog, sans boutons trompeurs. Si un lot est partiellement réalisé, fournir la liste exacte des exigences manquantes et un parcours alternatif utile.

## 19.1 Instructions de réalisation à transmettre à Claude

- Considérer ce document comme le référentiel fonctionnel. Lire en entier avant de modifier le projet. Respecter les identifiants d'objets, de relations, d'événements et de tests ; une adaptation technique est possible si elle conserve les comportements.
- Proposer un plan de réalisation par lots, mais livrer des incréments fonctionnels plutôt qu'une maquette complète sans données persistantes. Prévoir un registre de couverture : exigence/lot, implémentée, testée, bloquée ou reportée. Signaler les contradictions et demander arbitrage uniquement lorsqu'elles empêchent une progression sûre.
- Retenir PWA installable, Vercel pour déploiement, Supabase éventuellement pour les données ; ne pas inventer d'identifiants, clés, comptes ou intégration ChatGPT. Choisir les technologies, structures internes, migrations, tests et protections adaptées. Pas de prescription de design dans ce cahier des charges.
- Distinguer données de démonstration et données réelles ; ne jamais initialiser de faux résultats, transactions, scores ou séries. Proposer un jeu de test réinitialisable et séparé.
- Prévoir des tests des règles déterministes indépendamment des écrans ; tester hors ligne, fermeture/réouverture, pliage/dépliage et conflits. Vérifier sauvegarde et restauration avant usage de données personnelles importantes.
- Préserver une source de vérité et des agrégats recalculables. Ne pas dépendre de l'IA pour exécuter les règles. Les fonctionnalités déclarées disponibles doivent réellement fonctionner.
- Après chaque lot : fournir les fonctions livrées, les scénarios exécutés, résultats de tests, limites, données à confirmer et étapes de mise en service concrètes. Demander validation humaine pour décisions importantes et avant toute opération destructrice.

# 20. Décisions, limites et arbitrages ouverts

| Sujet | Décision proposée / à confirmer |
|---|---|
| Forme | PWA retenue par le propriétaire, remplaçant la proposition native Android ; usages Fold7 conservés |
| Déploiement / données | Vercel retenu ; Supabase éventuel, choix final Claude ; pas de compte/configuration déjà réalisés |
| Langue / fuseau / devise | Français, Africa/Abidjan, XOF/FCFA proposés ; modifiables |
| Routines de démarrage | 10 min rappel, 25 min production, 3 min bilan ; activation explicite ; pas de dates ou résultats imposés |
| Objectifs actifs | Aucun objectif SMART chiffré imposé ; exemple professionnel à valider ; anciens projets non actifs par défaut |
| Priorisation et séries | Conventions proposées §06/08, notamment inconnus et minimum ; à éprouver sur données réelles |
| Révisions | Cycle J+1/3/7/14/30 retenu ; consolidation et regroupement proposés §09 |
| Variables et analytics | 12 indicateurs initiaux proposés ; corrélations avancées P1 ; seuil 30 paires non scientifique universel |
| Relations | Cartographie simple P0, tableau d'idées avancé P1 ; conserver liens dès le premier lot |
| Synchronisation IA | CORE LINK manuel P0 ; pas de promesse d'accès direct au projet ChatGPT ou d'API incluse dans l'abonnement |
| Notifications | Rappels conditionnés aux permissions/capacités PWA ; repli à l'ouverture |
| Confidentialité | Données physiques/financières exclues des échanges détaillés CORE par défaut ; réglage volontaire |
| Profil initial | R01–R10 structure connue ; valeurs exhaustives et données actuelles à importer/confirmer |
| Design | Exclu : prochaine conversation distincte |
| Validation | Aucun code, prototype déployé ni test réel effectué par ce document. Règles et seuils à valider durant réalisation et usage. |

**Definition of done V1 :** l'utilisateur peut organiser sa mémoire, créer et poursuivre des objectifs, accomplir des routines et révisions, visualiser ses résultats, consulter les relations et échanger avec CORE, même après une interruption réseau, sans double saisie ni faux indicateurs. La synchronisation distante est annoncée uniquement si les tests de L4 sont concluants. Toute limite restante est documentée.

**Principe directeur :** externaliser la mémoire, clarifier la pensée, structurer l'action, démontrer la progression.
