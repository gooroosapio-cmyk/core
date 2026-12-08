# Rapport de tests

Dernière exécution : 8 décembre 2026 — Lot 4 (v0.5.0). Environnement : conteneur Linux, Node 22, PostgreSQL 16 local, Chromium (Playwright).

> Un test simulant une largeur de Fold ne remplace pas un test sur l'appareil physique. Les tests marqués « Non testé » n'ont pas été exécutés.

## Automatisés

| Suite | Commande | Résultat |
|---|---|---|
| Unitaires (dépôt local, FOCUS, sessions, HORIZON, AT-REV, relations, fusion, cadences, séries, occurrences, décisions, PRISME, CODEX, NEXUS, planificateur de rappels) | `npm test` | 83/83 réussis |
| Règles SQL SYN + isolation + abonnements push | `npm run test:sql` | 27/27 réussis |
| Synchronisation bout en bout | `npm run test:e2e` | 8/8 réussis |
| Fumée navigateur hors ligne | `node tests/browser/offline-smoke.mjs` | 18/18 réussis |
| Parcours Lot 1 (navigateur, hors ligne) | `node tests/browser/lot1-flow.mjs` | 23/23 réussis |
| Parcours Lot 2 (navigateur, hors ligne, horloge avancée au lendemain midi) | `node tests/browser/lot2-flow.mjs` | 20/20 réussis |
| Parcours Lot 3 (navigateur, hors ligne, horloge fixée au 7 puis au 10 déc. 2026) | `node tests/browser/lot3-flow.mjs` | 18/18 réussis |
| Parcours Lot 4 (navigateur, hors ligne, horloge fixée au 8 déc. 2026, 7 écrans × 5 largeurs) | `node tests/browser/lot4-flow.mjs` | 14/14 réussis |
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
| Export complet et restauration | Export JSON implémenté | — | Restauration non implémentée | Non testé (Lot 5) |
| Migration depuis une version précédente | — | — | Première version | Non testé |
| Installation et ouverture hors ligne | Navigateur : 1er chargement en ligne, rechargement hors ligne | App servie par le service worker | Conforme | Réussi (Chromium ; Fold : non testé) |
| Vérification des six thèmes | Mode sombre vérifié | — | — | Partiel |
| Performances (milliers d'objets) | — | — | — | Non testé |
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
| T23 changement de règle sans effet rétroactif | `lot3.test.ts` + navigateur (date du jour refusée) | Réussi |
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

## Recette T01–T55 et UX-01–UX-16
Pas encore déroulée en entier ; elle est prévue au Lot 5. Les critères des Lots 1 à 4 sont couverts par les tableaux ci-dessus. Une recette sur Fold7 physique reste à faire.

## Anomalies restantes
- Pas encore de test sur Fold7 physique ni entre deux appareils réels avec le Supabase de production (nécessite la création du compte par le propriétaire).
