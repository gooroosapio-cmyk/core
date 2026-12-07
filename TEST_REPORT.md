# Rapport de tests

Dernière exécution : 7 décembre 2026 — Lot 0 (v0.1.0). Environnement : conteneur Linux, Node 22, PostgreSQL 16 local, Chromium (Playwright).

> Un test simulant une largeur de Fold ne remplace pas un test sur l'appareil physique. Les tests marqués « Non testé » n'ont pas été exécutés.

## Automatisés

| Suite | Commande | Résultat |
|---|---|---|
| Unitaires (dépôt local) | `npm test` | 6/6 réussis |
| Règles SQL SYN + isolation | `npm run test:sql` | 22/22 réussis |
| Synchronisation bout en bout | `npm run test:e2e` | 8/8 réussis |
| Fumée navigateur hors ligne | `node tests/browser/offline-smoke.mjs` | 18/18 réussis |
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
| Validation unique d'une occurrence | e2e #6 + SQL SYN-07 | Une seule occurrence | Conforme (niveau données) | Réussi (écran PULSE : Lot 3) |
| Calcul des dates de révision | — | — | — | Non testé (Lot 2) |
| Reprise d'un minuteur | — | — | — | Non testé (Lot 1) |
| Pliage pendant une saisie | Navigateur : 360→1280 px avec détail ouvert et texte saisi | Texte et sélection conservés | Conforme | Réussi (simulé) |
| Dépliage pendant une session | — | — | — | Non testé (sessions : Lot 1) |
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

## Recette T01–T55 et UX-01–UX-16
Non commencée : les critères portent majoritairement sur les organes des Lots 1 à 4. Le cadrage UI/UX (UX-01–16) n'a pas encore été lu.

## Anomalies restantes
- Pas encore de test sur Fold7 physique ni entre deux appareils réels avec le Supabase de production (nécessite la création du compte par le propriétaire).
