# Rapport de tests

Dernière exécution : 8 décembre 2026 — P2 (v0.10.0). Environnement : conteneur Linux, Node 22, PostgreSQL 16 local, Chromium (Playwright).

> Un test simulant une largeur de Fold ne remplace pas un test sur l'appareil physique. Les tests marqués « Non testé » n'ont pas été exécutés.

## Automatisés

| Suite | Commande | Résultat |
|---|---|---|
| Unitaires (dépôt local, FOCUS, sessions, HORIZON, AT-REV, relations, fusion, cadences, séries, occurrences, décisions, PRISME, CODEX, NEXUS, planificateur de rappels, import/restauration, exports CSV/Markdown, pièces jointes, cycles, preuve-fichier, tri par lot, déplacements FORGE, séances Body, T50, T51, KNO04/DIS04, bilans figés, collections, graphe, archive ZIP, règle adaptative, finance P1, variables P1, corrélations, expériences, tableau de pensée, carte globale, chemin, prérequis, import de notes, exercices NEXUS, racinisation et TF-IDF, recherche par proximité, suggestions de connexions et validation) | `npm test` | 161/161 réussis |
| Règles SQL SYN + isolation + abonnements push + types P1 | `npm run test:sql` | 28/28 réussis |
| Synchronisation bout en bout (dont restauration puis synchro) | `npm run test:e2e` | 9/9 réussis |
| Fumée navigateur hors ligne | `node tests/browser/offline-smoke.mjs` | 18/18 réussis |
| Parcours Lot 1 (navigateur, hors ligne) | `node tests/browser/lot1-flow.mjs` | 23/23 réussis |
| Parcours Lot 2 (navigateur, hors ligne, horloge avancée au lendemain midi) | `node tests/browser/lot2-flow.mjs` | 20/20 réussis |
| Parcours Lot 3 (navigateur, hors ligne, horloge fixée au 7 puis au 10 déc. 2026) | `node tests/browser/lot3-flow.mjs` | 18/18 réussis |
| Parcours Lot 4 (navigateur, hors ligne, horloge fixée au 8 déc. 2026, 7 écrans × 5 largeurs) | `node tests/browser/lot4-flow.mjs` | 14/14 réussis |
| Parcours compléments (navigateur, hors ligne : cycle et bilan, preuve-fichier, favoris, tri par lot, glisser-déposer, séance Body, T50, T24 notifications refusées, axe-core, 360/412 px) | `node tests/browser/complements-flow.mjs` | 17/17 réussis (deux exécutions) |
| Parcours compléments restants (navigateur, hors ligne : collections, boucle refusée, graphe et recentrage souris/clavier, KNO04/DIS04, bilan hebdomadaire figé, archive ZIP exportée puis relue, règle adaptative, axe-core, 360/412 px) | `node tests/browser/remaining-flow.mjs` | 12/12 réussis |
| Parcours P1 (navigateur, hors ligne : comptes, transfert neutre, export CSV, conflit totaux/transactions, corrélations ≥ 30 paires et décalage, hypothèse → expérience → conclusion, tableau de pensée glissé puis rechargé, groupe, retrait T54, parcours de prérequis, carte globale, chemin, import de notes, exercices NEXUS, axe-core 7 écrans, 360/412 px) | `node tests/browser/p1-flow.mjs` | 12/12 réussis |
| Parcours P2 (navigateur, hors ligne : recherche exacte sans résultat puis par proximité avec explication, suggestions sur une fiche sans lien créé avant validation, relier, écarter, proposer de nouveau, connexions à examiner sans paire déjà reliée, axe-core 3 écrans, 360/412 px) | `node tests/browser/p2-flow.mjs` | 7/7 réussis |
| Parcours Lot 5 (navigateur, hors ligne : restauration de 3 245 objets, temps de chargement, exports, pièce jointe, clavier, axe-core 11 écrans × 6 thèmes, texte agrandi) | `node tests/browser/lot5-flow.mjs` | 12/12 réussis |
| Migration `p1_types` appliquée au projet (types `account`, `transaction`, `experiment`, `hypothesis`, `board`) | SQL sur le projet : 35 types, les cinq présents | Réussi (aucune modification de la fonction `byk-notify` : pas de redéploiement) |
| Migration `collection_type` appliquée ; fonction `byk-notify` redéployée (version 2) | Retour de l'outil Supabase : migration réussie, fonction ACTIVE | Réussi (appel de la fonction depuis ce conteneur : **non testé**, hôte Supabase bloqué par le réseau de la session) |
| Migrations `cycle_type` et `realtime` appliquées au projet | SQL : type `cycle` accepté, `search_path` figé ; `objects` dans la publication `supabase_realtime` | Réussi |
| Isolation du stockage des pièces jointes (projet de production, transaction annulée) | SQL en tant que compte A, compte B et `anon` | Réussi : dossier propre accepté, dossier d'un autre compte refusé, `anon` ne voit rien |
| Fonction `byk-notify` déployée (appel depuis la base via `pg_net`) | GET, POST sans secret, passage du cron | Clé publique renvoyée ; 401 sans secret ; cron 200 (0 abonné) |
| Vérification des types + build | `npm run build` | Réussi |

## Scénarios techniques du mandat (§19)

| Scénario | Procédure | Attendu | Observé | Statut |
|---|---|---|---|---|
| Création hors ligne | e2e #1 : appareil hors ligne, `create('thought')` | Objet utilisable, 1 opération en file | Conforme | Réussi (pensée ; connaissance = Lot 2) |
| Fermeture complète et réouverture | e2e #1 : fermeture de la base, nouvelle instance ; navigateur : nouvelle page hors ligne | Objet et file intacts | Conforme | Réussi |
| Synchro après retour réseau | e2e #1 | File vidée, « synchronisé » horodaté | Conforme | Réussi |
| Consultation depuis un 2e appareil | e2e #1 : 2e base vierge, PULL | Pensée présente | Conforme | Réussi (simulé ; appareils physiques : non testé) |
| Modification simultanée | e2e #3 (champs différents) / #4 (même champ) | Fusion / conflit | Conforme | Réussi |
| Résolution d'un conflit | e2e #4 | Version choisie sur les deux appareils | Conforme | Réussi |
| Nouvelle tentative sans duplication | e2e #2 : accusé perdu après validation serveur | 1 objet, 1 opération serveur | Conforme | Réussi |
| Synchro d'une suppression | e2e #5 | Marqueur, contenu effacé, absent du 2e appareil | Conforme | Réussi |
| Validation unique d'une occurrence | e2e #6 + SQL SYN-07 | Une seule occurrence | Conforme | Réussi (données + `lot3-flows.test.ts` + écran PULSE) |
| Calcul des dates de révision | `lot2.test.ts` (T25) + navigateur | 8, 10, 14, 21 déc., 6 janv. | Conforme | Réussi |
| Reprise d'un minuteur | Navigateur : session lancée, page fermée, nouvelle page | Temps écoulé conservé, minuteur actif | Conforme | Réussi |
| Pliage pendant une saisie | Navigateur : 360→1280 px avec détail ouvert et texte saisi | Texte et sélection conservés | Conforme | Réussi (simulé) |
| Dépliage pendant une session | Session stockée dans IndexedDB, coquille sans démontage au changement de largeur ; parcours 360→1280 px sur /plongee | Session conservée | Aucun débordement ; session intacte | Réussi (simulé ; Fold : non testé) |
| Changement de thème sans perte de brouillon | Navigateur : passage en sombre | Thème appliqué | Thème conforme ; conservation du brouillon couverte par le stockage IndexedDB (test dédié à ajouter) | Partiel |
| Échec d'enregistrement sans perte | Code : texte conservé dans le dialogue + brouillon | — | Non provoqué en test | Non testé |
| Expiration de session avec opérations en attente | e2e #8 | État « Session expirée », file conservée puis envoyée | Conforme | Réussi |
| Isolation des comptes | SQL (lecture, écriture, conflits, PULL) + e2e #7 | Aucun accès | Conforme | Réussi |
| Export complet et restauration | `lot5.test.ts` (base vide, base existante, autre compte), e2e #9, navigateur | Comptes et indicateurs identiques, aucun doublon | Conforme | Réussi |
| Migration depuis une version précédente | — | — | Première version | Non testé |
| Installation et ouverture hors ligne | Navigateur : 1er chargement en ligne, rechargement hors ligne | App servie par le service worker | Conforme | Réussi (Chromium ; Fold : non testé) |
| Vérification des six thèmes | axe-core sur 11 écrans × 3 modes × 2 accents | Aucune violation grave (contraste compris) | Conforme | Réussi (rendu automatique ; jugement visuel humain : non testé) |
| Performances (milliers d'objets) | Navigateur : 3 245 objets restaurés hors ligne | Écrans < 3 s | FOCUS 88 ms, SCAN 286 ms, PULSE 138 ms, CORTEX 195 ms, FORGE 290 ms, PRISME 188 ms, ENGRAM 266 ms ; aperçu 206 ms ; import ≈ 3,4 s | Réussi (Chromium de bureau ; Fold : non testé) |
| États vides, erreurs, inconnus | SAS vide, corbeille vide, « Jamais synchronisé » | Messages explicites | Conforme (visuel) | Partiel |
| Contrôles de sécurité Supabase | Analyseur Supabase + droits `anon` | Aucun avertissement | 1 avertissement corrigé (search_path) ; `anon` sans droit | Réussi |

## Lot 1 — règles vérifiées
| Règle | Vérification | Statut |
|---|---|---|
| PIL-01/02 classement transparent et stable | `domain.test.ts` (urgence, impact, départage stable) | Réussi |
| PIL-03 épinglage jamais déplacé, épinglage périmé signalé | `domain.test.ts` + navigateur | Réussi |
| PIL-04 durées compatibles avec la disponibilité | `domain.test.ts` + navigateur (10 min) | Réussi |
| Prérequis : action dépendante non proposée, pas de cycle | `domain.test.ts` | Réussi |
| Le minuteur ne valide jamais l'action | `flows.test.ts` (pause, fin) | Réussi |
| « Complet » + preuve exigée → action terminée, preuve `declared` | `flows.test.ts` + navigateur | Réussi |
| Partiel → prochaine étape ; abandon → action inchangée | `flows.test.ts` | Réussi |
| Session manuelle datée sans effet sur le statut | `flows.test.ts` | Réussi |
| PIL-07 tri des pensées capturées pendant la session | Navigateur | Réussi |
| Conversion SAS → action brouillon reliée, original conservé, idempotente | `flows.test.ts` + navigateur | Réussi |
| Une action brouillon n'est jamais proposée en mission | Navigateur | Réussi |
| Bilan validé conservé après rechargement | Navigateur | Réussi |
| SCAN insensible aux accents, « retirer les filtres » | Navigateur | Réussi |

## Lot 2 — critères vérifiés
| Critère | Vérification | Statut |
|---|---|---|
| T03 idée → projet brouillon, original et relation conservés | `lot2-flows.test.ts` | Réussi |
| T04 lier concept, objectif ; navigation dans les deux sens, une seule entrée | `lot2-flows.test.ts` + navigateur | Réussi (preuve ↔ objectif : via résultats et liens) |
| T05 fusion de synonymes : alias, sources, liens, historique ; plus de révision sur l'absorbé | `lot2-flows.test.ts` + navigateur | Réussi |
| T06 objectif 0→3, un résultat validé = 33,33 % | `lot2.test.ts` | Réussi |
| T07 réduction 180→60, actuel 120 = 50 % ; absent = non mesurable | `lot2.test.ts` + navigateur | Réussi |
| T08 départ = cible : statut, pas de division par zéro | `lot2.test.ts` | Réussi |
| T09 qualitatif sans preuve : aucun pourcentage | `lot2.test.ts` | Réussi |
| T25 dates de révision depuis J0 = 7 déc. 2026 | `lot2.test.ts` | Réussi |
| T26 échec J+3 → consolidation J+1, jalon J+7 préservé | `lot2.test.ts`, `lot2-flows.test.ts`, navigateur (échec à J+1) | Réussi |
| T28 absence → rattrapage groupé, une tentative, retards visibles | `lot2.test.ts`, `lot2-flows.test.ts` | Réussi |
| T29 concept archivé : plus d'échéance, historique intact | `lot2.test.ts` | Réussi |
| T30 invalider une preuve recalcule le niveau démontré | `lot2.test.ts` (calcul) ; bouton « Invalider » dans l'écran | Partiel (écran non automatisé) |
| T55 revue avec objectif suspendu : cible et historique conservés | `lot2.test.ts` (reviewPatch) | Réussi |
| VIS-05 au plus 3 projets actifs recommandés, dépassement motivé | Code (invite de motif) | Non automatisé |
| VIS-06 jalon validé sur preuve ou validation explicite | `lot2-flows.test.ts` + navigateur | Réussi |
| VIS-07 revue après échéance, valeurs antérieures conservées | `lot2.test.ts` + navigateur | Réussi |
| Rappel : réponse conservée au rechargement, évaluation obligatoire | Navigateur | Réussi |

## Lot 3 — critères vérifiés
| Critère | Vérification | Statut |
|---|---|---|
| T13–T21 cadences (jours, multi, quota, mensuelle 31 et 29 février, tous les N, ponctuelle, conditionnelle) | `lot3.test.ts` | Réussi |
| T22 correction d'occurrence : motif exigé, historique | `lot3-flows.test.ts` + navigateur | Réussi |
| T18 changement de règle sans effet rétroactif (libellé T23 corrigé) | `lot3.test.ts` + navigateur (date du jour refusée) | Réussi |
| T35 jours sans donnée = inconnus, série non confirmée | `lot3.test.ts`, `lot3-flows.test.ts`, navigateur | Réussi |
| T42 validation unique d'une occurrence (deux saisies → un objet) | `lot3-flows.test.ts` + e2e #6 | Réussi |
| RC09 taux : dénominateur nul → non applicable | `lot3.test.ts` | Réussi |
| Quota : séances séparées, jours distincts, retrait puis rajout | `lot3-flows.test.ts` + navigateur | Réussi |
| Minimum ne comptant pas dans la série | Navigateur (15 pompes = minimum, série 0) | Réussi |
| Reprise après 2 jours, action de 5 minutes créée sur consentement | Navigateur | Réussi |
| Décision : consignation bloquée sans choix/justification, raisonnement figé, réexamen séparé, révision liée `REEXAMINE` | `lot3-flows.test.ts` + navigateur | Réussi |
| Décision à réexaminer affichée dans FOCUS | Navigateur | Réussi |
| Pensée clarifiée dans FORGE (titre, tags, collection) sans perte du texte original | Navigateur | Réussi |
| Domaine CORTEX libre, aucune liste prédéfinie | `lot3-flows.test.ts` + navigateur | Réussi |
| Programme allégé au-delà de 7 jours | Code (libellé conditionnel) | Non automatisé |
| Protection d'occurrence | Code (bouton si autorisé) | Non automatisé |

## Lot 4 — critères vérifiés
| Critère | Vérification | Statut |
|---|---|---|
| Aucune variable active par défaut ; activation idempotente | `lot4.test.ts` + navigateur | Réussi |
| Jour sans donnée absent (pas de 0), couverture affichée, aucune interpolation | `lot4.test.ts` + navigateur | Réussi |
| Taux : dénominateur réel, dû et repos exclus | `lot4.test.ts` | Réussi |
| Mesure datée dans le futur ou hors échelle refusée ; dernière saisie du jour fait foi | `lot4.test.ts` + navigateur | Réussi |
| Épisodes de reprise (durée, épisode en cours séparé) | `lot4.test.ts` | Réussi |
| Finance : total manquant → « À renseigner », jamais 0 | `lot4.test.ts` + navigateur | Réussi |
| Body : séance, progression par exercice | `lot4.test.ts` + navigateur | Réussi |
| Bilan hebdomadaire : action créée seulement sur demande, en brouillon | Navigateur | Réussi |
| R10 : 7 propositions, rien enregistré avant confirmation, confirmation idempotente, reformulation versionnée | `lot4.test.ts` + navigateur | Réussi |
| NEXUS export : catégories exclues absentes, consentement tracé | `lot4.test.ts` + navigateur | Réussi |
| NEXUS import : texte libre → note ; doublon, refus, inconnu, périmé ; application en brouillon ; second import sans doublon | `lot4.test.ts` + navigateur | Réussi |
| ENGRAM : faits passés filtrables | Navigateur | Réussi |
| Rappels : fenêtre de 30 min, une seule fois, pas si déjà validé, silence (y compris à cheval sur minuit), plafond | `lot4.test.ts` | Réussi |
| Abonnements push isolés par compte ; journal et clés inaccessibles au client | `test:sql` | Réussi |
| Réglages → Rappels : état honnête, préférences persistées | Navigateur | Réussi |
| Réception réelle d'une notification sur téléphone | — | **Non testé** (nécessite un compte réel et un appareil) |
| Bilan mensuel, variables personnelles, ENGRAM « aller au jour » | Code | Non automatisé |

## Lot 5 — critères vérifiés
| Critère | Vérification | Statut |
|---|---|---|
| Fichier non JSON, format inconnu, version future, empreinte altérée → refus avant écriture | `lot5.test.ts` + navigateur | Réussi |
| Erreurs ligne par ligne (identifiant invalide, type inconnu, contenu manquant, doublon) isolées, le reste importable | `lot5.test.ts` | Réussi |
| Restauration sur base vide : mêmes identifiants, mêmes comptes et indicateurs, opérations mises en file | `lot5.test.ts` | Réussi |
| Base existante : fusion garde la version locale, restauration remet celle de la sauvegarde ; rien n'est supprimé | `lot5.test.ts` | Réussi |
| Objet purgé non ressuscité ; relation vers un objet absent isolée ; références non résolues signalées | `lot5.test.ts` | Réussi |
| Second import du même fichier : aucun doublon | `lot5.test.ts` + navigateur | Réussi |
| Autre compte : identifiants recalculés, second import sans doublon | `lot5.test.ts` | Réussi |
| Restauration sur un nouvel appareil puis synchro : aucun doublon, un conflit explicite, version serveur non écrasée | e2e #9 | Réussi |
| Export préalable proposé et confirmation exigée avant modification de données existantes | Navigateur | Réussi |
| CSV : séparateur « ; », BOM UTF-8, virgule décimale, aucun jour sans donnée | `lot5.test.ts` + navigateur | Réussi |
| Markdown des connaissances | `lot5.test.ts` + navigateur | Réussi |
| Pièce jointe hors ligne, envoi après synchro, empreinte vérifiée, suppression distante d'abord | `lot5.test.ts` (stockage simulé) + navigateur (hors ligne) | Réussi |
| Envoi réel vers Supabase Storage depuis l'application | — | **Non testé** (le conteneur ne joint pas supabase.co ; seules les règles d'accès ont été vérifiées en SQL) |
| Chargement à la demande des écrans, SAS paginé par 50 | Build + navigateur | Réussi |

## Compléments (v0.7.0) — critères vérifiés
| Critère | Vérification | Statut |
|---|---|---|
| Cycle : phases contiguës J1–J90, fin = départ + 89 j, position et phase courante | `complements.test.ts` | Réussi |
| Cycle : aucune date imposée ; démarrage refusé sans date ni intention ; second cycle actif seulement sur confirmation | `complements.test.ts` + navigateur | Réussi |
| Bilan de cycle : décisions consignées sans modifier les objectifs ; faits figés ; version précédente conservée | `complements.test.ts` + navigateur | Réussi |
| ENGRAM E74 (démarrage, clôture) ; FOCUS affiche jour et phase | `complements.test.ts` + navigateur | Réussi |
| PIL-06 : fichier seul satisfait une preuve exigée, joint à l'action ; > 10 Mo refusé sans rien écrire | `complements.test.ts` + navigateur | Réussi |
| Clôture : quitter l'écran juste après ne perd ni l'action terminée ni le fichier | Navigateur (défaut trouvé puis corrigé : la session est écrite en dernier) | Réussi |
| Favoris CORTEX et SCAN | Navigateur | Réussi |
| Tri par lot : seules les pensées concernées, historique, corbeille réversible | `complements.test.ts` + navigateur | Réussi |
| FORGE : glisser-déposer entre colonnes et dans une colonne, boutons Monter/Descendre | `complements.test.ts` + navigateur (souris) | Réussi (glisser au doigt sur le Fold : non testé) |
| Séance Body comptée : oui/non, quota, niveaux en minutes ; autre unité non inventée ; créneau renseigné non écrasé | `complements.test.ts` + navigateur | Réussi |
| Temps réel : changement d'un autre appareil → PULL | Code + publication vérifiée en SQL | **Non testé de bout en bout** (le conteneur ne joint pas Supabase) |
| Logo et icônes du pack | Navigateur (fichier servi, marque affichée) | Réussi (rendu sur l'écran d'accueil du Fold : non testé) |

## Compléments restants (v0.8.0) — critères vérifiés
| Critère | Vérification | Statut |
|---|---|---|
| KNO04 : distribution N0–N5 sur preuves ; fusionnés exclus ; sans concept → vide, jamais 0 | `remaining.test.ts` + navigateur | Réussi |
| DIS04 : série en cours et record par routine (§8.4) | `remaining.test.ts` + navigateur | Réussi |
| Bilans hebdo/mensuel : brouillon non figé ; validation fige ; correction → recalcul distinct ; revalidation conserve la version | `remaining.test.ts` + navigateur | Réussi |
| Bilan mensuel : finance réelle du mois, prévision ignorée, total absent = à renseigner | `remaining.test.ts` | Réussi |
| Collections : objet dans plusieurs collections ; retrait sans suppression ; ordre manuel ; boucle refusée ; parent supprimé → racine | `remaining.test.ts` + navigateur | Réussi |
| Graphe : voisinage direct et 2 niveaux, liens inverses, filtres ; recentrage souris et clavier ; retour | `remaining.test.ts` + navigateur | Réussi |
| Archive ZIP : aller-retour exact, CRC ; restauration vers un autre compte avec empreinte vérifiée, fichier en attente d'envoi ; fichier altéré refusé ; second passage sans effet | `remaining.test.ts` + navigateur (export puis relecture) | Réussi |
| Règle adaptative : désactivée par défaut (exemple du cahier des charges inchangé) ; allongement, raccourcissement, borne avant le jalon suivant ; tentatives antérieures ignorées ; versions ; tentative suit le jalon ajusté | `remaining.test.ts` + navigateur | Réussi |
| Rappels push avec règle adaptative | Code partagé (`sync-edge.sh`) + fonction redéployée | Non testé sur l'appareil |
| Accessibilité des nouveaux écrans ; 360/412 px | axe-core + navigateur | Réussi (un défaut trouvé puis corrigé : nœuds cliquables dans un graphe déclaré image) |

## P1 (v0.9.0) — critères vérifiés
| Critère | Vérification | Statut |
|---|---|---|
| Finance : soldes datés, transfert = deux mouvements liés neutres (T53), remboursement déduit de sa catégorie (jamais un revenu), dette = passif, devises non converties, date future et transfert entre devises refusés | `p1.test.ts` + navigateur | Réussi |
| Finance : totaux saisis et transactions jamais additionnés ; conflit signalé ; source choisie par mois ; FIN01–FIN05 suivent la source retenue ; export CSV | `p1.test.ts` + navigateur | Réussi |
| COG04 (délai de démarrage), COG05 (calibrage), BUS03 (finalisation, annulées à part), BUS04 (par type), BOD05 (1–5, distribution) ; historique reconstitué KNO04/DIS04 | `p1.test.ts` | Réussi |
| Corrélations : < 30 paires ou variance nulle → aucun coefficient (T52) ; manquants jamais à 0 ; décalage ; Pearson/Spearman ; tendance temporelle, autocorrélation, extrêmes, comparaisons multiples signalés | `p1.test.ts` + navigateur | Réussi |
| Expériences (E58) : protocole complet exigé, référence avant intervention, jours atypiques exclus, « adopter » = action brouillon à valider | `p1.test.ts` + navigateur | Réussi |
| Tableau de pensée : cartes-références uniques, positions sauvegardées (glisser puis recharger), groupes, rangement par groupe, retrait sans suppression (T54) | `p1.test.ts` + navigateur | Réussi (glisser au doigt sur le Fold7 : **non testé**) |
| CORTEX : carte globale filtrée, chemin le plus court, parcours de prérequis et lacunes (boucle signalée), import de notes (doublon décoché, texte hors définition), exercices demandés via NEXUS | `p1.test.ts` + navigateur | Réussi (un défaut trouvé puis corrigé : liens [[…]] contenant des crochets) |
| Petites largeurs | navigateur 360/412 px | Réussi (un défaut trouvé puis corrigé : texte d'accessibilité des tableaux qui débordait de la page) |

## P2 (v0.10.0) — critères vérifiés
| Critère | Vérification | Statut |
|---|---|---|
| Racinisation française : formes voisines rapprochées (planifier/planification), mots vides et nombres ignorés, accents neutralisés | `p2.test.ts` | Réussi |
| Recherche par proximité : classement TF-IDF, titre et alias pondérés, filtre par type, mots affichés sous leur forme lue ; la recherche exacte reste le mode par défaut | `p2.test.ts` + navigateur | Réussi |
| Suggestions : objets déjà reliés, fusionnés, à la corbeille et paires écartées exclus ; seuil de mots communs | `p2.test.ts` | Réussi |
| Aucune relation créée sans validation ; relier = origine `suggestion` et justification ; écarter masque la paire ; réinitialisation ; doublon refusé | `p2.test.ts` + navigateur | Réussi |
| Connexions à examiner : paire déjà reliée absente, écarter retire la paire | navigateur | Réussi |
| Accessibilité et petites largeurs | axe-core 3 écrans ; 360/412 px | Réussi |
| Qualité des suggestions sur le corpus réel du propriétaire | — | **Non testé** (approximation lexicale, à juger à l'usage) |

## Recette T01–T55 et UX-01–UX-16
Statuts : **Réussi** = test automatisé exécuté et passé ; **Partiel** = une partie seulement est automatisée ; **Non automatisé** = implémenté, vérifié par lecture du code seulement ; **Non testé** = rien n'a été exécuté ; **P1** = fonction non livrée (aucun bouton). Tous les tests navigateur tournent dans Chromium sur une largeur simulée : **aucun cas n'a été déroulé sur le Fold7 physique.**

| Cas | Objet | Vérification | Statut |
|---|---|---|---|
| T01 | Profil vide : capture et FOCUS accessibles, inconnus visibles | Tous les parcours navigateur partent d'une base vide | Réussi |
| T02 | Idée minimale hors ligne, retrouvée après fermeture, pas de tâche | e2e #1, offline-smoke, `flows.test.ts` | Réussi |
| T03 | Idée → projet brouillon, original et relation | `lot2-flows.test.ts` | Réussi |
| T04 | Liens concept, idée, objectif, preuve dans les deux sens | `lot2-flows.test.ts` + navigateur | Réussi |
| T05 | Fusion de synonymes | `lot2-flows.test.ts` + navigateur | Réussi |
| T06 | Objectif 0→3, un résultat = 33,33 % | `lot2.test.ts` | Réussi |
| T07 | Réduction 180→60, actuel 120 = 50 % | `lot2.test.ts` | Réussi |
| T08 | Départ = cible | `lot2.test.ts` | Réussi |
| T09 | Qualitatif sans preuve : aucun pourcentage | `lot2.test.ts` | Réussi |
| T10 | Action bloquée exclue de la recommandation | `domain.test.ts` | Réussi |
| T11 | Capture pendant le minuteur | Navigateur Lot 1 (PIL-07) | Réussi |
| T12 | Pause, fermeture, réouverture ; pas de validation implicite | `flows.test.ts` + navigateur | Réussi |
| T13–T17 | Occurrences uniques, repos, créneaux, quota, 31 et 29 février | `lot3.test.ts` | Réussi |
| T18 | Changement de cadence sans effet rétroactif | `lot3.test.ts` + navigateur | Réussi |
| T19 | Minimum et standard distincts | `lot3.test.ts` + navigateur | Réussi |
| T20 | Repos et protection dans la série | `lot3.test.ts` (calcul) | Réussi (bouton « Protéger » non automatisé) |
| T21 | Inconnue puis manquée confirmée | `lot3.test.ts` | Réussi |
| T22 | Correction motivée, historique | `lot3-flows.test.ts` + navigateur | Réussi |
| T23 | Routine en pause ou terminée : aucune relance | `lot4.test.ts` | Réussi |
| T24 | Notifications refusées : fonctions intactes, rappels visibles dans l'app | Navigateur : permission forcée à « refusée » → Réglages l'affiche, activation désactivée ; FOCUS affiche la routine due | Réussi (sur appareil : non testé) |
| T25 | Dates de révision depuis J0 | `lot2.test.ts` | Réussi |
| T26 | Échec J+3 | `lot2.test.ts` + navigateur | Réussi |
| T27 | Réponse avec aide tracée | `lot2-flows.test.ts` (`helpUsed`) | Réussi |
| T28 | Rattrapage groupé | `lot2.test.ts`, `lot2-flows.test.ts` | Réussi |
| T29 | Concept archivé | `lot2.test.ts` | Réussi |
| T30 | Invalidation de preuve | `lot2.test.ts` | Partiel (écran non automatisé) |
| T31 | Variable non saisie : donnée absente, pas de 0 | `lot4.test.ts` + navigateur | Réussi |
| T32 | Session reliée à plusieurs piliers, totaux dédupliqués | Code (minutes comptées par session) | Non automatisé |
| T33 | Patrimoine 100 000 − 30 000 = 70 000 FCFA | `lot4.test.ts` | Réussi |
| T34 | Mesure corrigée après bilan : calculs actualisés, version du bilan conservée | `complements.test.ts` (bilan de cycle figé, revalidation versionnée) | Réussi (bilans hebdo/mensuel : faits recalculés, non figés) |
| T35 | Sept jours inconnus : reprise proposée, rien effacé | `lot3.test.ts` + navigateur | Réussi |
| T36 | Export CORE avec finance exclue | `lot4.test.ts` + navigateur | Réussi |
| T37 | Opération inconnue isolée | `lot4.test.ts` + navigateur | Réussi |
| T38 | Accepter une proposition, rejeter une autre ; import répété sans doublon | `lot4.test.ts` + navigateur | Réussi |
| T39 | Proposition sur version périmée | `lot4.test.ts` (état « périmé » signalé, rien n'est modifié) | Réussi |
| T40 | Hors ligne après installation, entrées conservées | offline-smoke | Réussi (Chromium ; Fold : non testé) |
| T41 | Reconnexion interrompue | e2e #2 | Réussi |
| T42 | Occurrence validée sur deux appareils | e2e #6 + SQL | Réussi (simulé) |
| T43 | Modifications contradictoires | e2e #4 | Réussi |
| T44 | Suppression contre copie ancienne | e2e #5, `lot5.test.ts` (pas de résurrection par import) | Réussi |
| T45 | Export complet puis restauration sur base vide | `lot5.test.ts`, e2e #9, navigateur | Réussi |
| T46 | Importer deux fois la même sauvegarde | `lot5.test.ts` + navigateur | Réussi |
| T47 | Pliage pendant capture ou session | Navigateur 360→1280 px | Réussi (simulé ; Fold : non testé) |
| T48 | Écran partagé / largeur réduite | Navigateur 320–1280 px, texte agrandi | Réussi (simulé) |
| T49 | Service IA indisponible | Aucune dépendance IA en V1 : tout fonctionne hors ligne | Réussi (par construction) |
| T50 | Catégorie CORE désactivée | `complements.test.ts` + navigateur (exclusion même cochée, avertissement sur les anciens exports) | Réussi |
| T51 | Changement de fuseau | `complements.test.ts` : « aujourd'hui » calculé à Tokyo ne change ni l'identité ni la date d'une occurrence | Réussi (l'application n'offre pas de réglage de fuseau : Africa/Abidjan) |
| T52 | Corrélations : moins de 30 paires → aucun coefficient | `p1.test.ts` + navigateur | Réussi |
| T53 | Transfert interne : deux soldes changent, flux consolidé neutre | `p1.test.ts` + navigateur | Réussi |
| T54 | Retirer une carte : objet source et relations conservés | `p1.test.ts` + navigateur | Réussi |
| T55 | Revue de cycle avec objectif suspendu | `lot2.test.ts`, `complements.test.ts` (bilan de cycle), navigateur | Réussi |
| UX-01 | Capture minimale, retrouvée après fermeture | Navigateur (clavier seul, rechargement) | Réussi (chronométrage humain : non testé) |
| UX-02 | Prochaine action en 5 s | — | Non testé (mesure humaine) |
| UX-03 | Plier/déplier sans perte | Navigateur | Réussi (simulé) |
| UX-04 | Six combinaisons accent/mode | axe-core, 11 écrans × 6 | Réussi (automatique) |
| UX-05 | Retour au mode Système après changement du thème téléphone | — | Non testé |
| UX-06 | Clavier seul et lecteur d'écran | Capture au clavier seul (navigateur) | Partiel (lecteur d'écran, rappel, sauvegarde, conflit : non testés) |
| UX-07 | Texte agrandi et zoom 200 % | Navigateur : texte grand + 640 px, aucun débordement | Réussi (simulé) |
| UX-08 | Contrastes réels, états pas seulement en couleur | axe-core ; grille PULSE texte + symbole | Réussi (contraste mesuré sur écran réel : non testé) |
| UX-09 | Aucun zéro fictif | `lot3.test.ts`, `lot4.test.ts`, CSV | Réussi |
| UX-10 | Finance/Body absents d'un paquet CORE par défaut | `lot4.test.ts` | Réussi |
| UX-11 | Minimum, standard, repos, protégé, manqué, inconnu distincts | `lot3.test.ts` + navigateur | Réussi |
| UX-12 | Correction qui actualise les agrégats | `lot3-flows.test.ts` | Réussi |
| UX-13 | Changements CORE seulement après sélection | `lot4.test.ts` + navigateur | Réussi |
| UX-14 | Sauvegarde, restauration, conflit sans écrasement silencieux | e2e #4, e2e #9, `lot5.test.ts` | Réussi |
| UX-15 | P1/P2 non présentées comme livrées | Revue des écrans (mentions « non disponible ») | Non automatisé |
| UX-16 | Aucun « Synchronisé » avant confirmation | e2e #1, #8 | Réussi |

Restent à faire par le propriétaire, sur le Fold7 : pliage/dépliage réel, écran partagé, réception d'une notification, envoi d'une pièce jointe, mise à jour en temps réel entre deux appareils, glisser-déposer au doigt dans FORGE, icône sur l'écran d'accueil, UX-02, UX-05, lecteur d'écran (TalkBack). Compléments restants : toucher un nœud du graphe au doigt (déplié et plié), télécharger une archive ZIP puis la restaurer depuis le téléphone (gestionnaire de fichiers Android).

## Anomalies restantes
- L'export JSON n'inclut pas les fichiers joints (seulement leur fiche) ; l'archive ZIP inclut ceux présents sur l'appareil, pas ceux restés seulement sur le serveur.
- Pas encore de test sur Fold7 physique ni entre deux appareils réels avec le Supabase de production (nécessite la création du compte par le propriétaire).
