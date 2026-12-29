# Architecture — BYAKUGAN V2

## Principes
- **Local d'abord** : chaque action est écrite dans IndexedDB avant d'être confirmée. L'indicateur « Enregistré sur cet appareil » n'apparaît qu'après l'écriture effective (`src/data/save.ts`). En cas d'échec, il affiche « Non enregistré » avec **Réessayer**.
- **Léger** : React 18, react-router, Dexie (IndexedDB), vite-plugin-pwa. Aucun service externe et aucune IA intégrée.
- **Pas de copie** : les listes intelligentes sont des filtres. Ma journée est une sélection datée qui pointe vers la tâche. Une même tâche n'existe qu'une fois.
- **Confidentialité** : aucune donnée ne quitte l'appareil. Aucune clé privilégiée côté client. La CSP (`vercel.json`) n'autorise que l'origine elle-même et Supabase, ce dernier pour la phase de synchronisation à venir.

## Arborescence
```
src/
  data/      types.ts, db.ts (schéma Dexie), actions.ts (toutes les écritures),
             backup.ts (export/import, reprise V1), hooks.ts, save.ts,
             atlas.ts (connaissances, révisions, pièces jointes), useAtlas.ts,
             goals.ts (objectifs, listes associées, mesures), useGoals.ts,
             resources.ts (ressources, abonnements, renouvellements, catégories, taux), useResources.ts
  domain/    dates.ts (fuseau, périodes), recurrence.ts, views.ts (filtres, tri,
             suggestions, arbitrage, recherche), notifications.ts (cartes, textes, vu / plus tard, envois à l'appareil), review.ts (cycle
             J+1/3/7/14/30), atlas.ts (domaines, filtres), markdown.ts, goals.ts (complétude
             SMART, deux progressions, formats), resources.ts (normalisation des coûts, devises,
             renouvellements, garde-fou secrets) — logique pure, testée
  ui/        primitives (Icon, Dialog, Menu, toasts, AutoField), TaskRow, TaskDetail,
             QuickAdd, Notes (éditeur enrichi), Markdown (rendu), KnowledgeDialog,
             TaskKnowledge, GoalWizard, GoalProgress, MeasureChart, GoalImages, GoalResources,
             ResourceDialog, ResourceParts (logo, synthèse, taux, catégories, renouvellement,
             évaluation), TaskResources, ListDialogs, nav
  views/     MyDay, ListView (Important, Planifié, En retard, Récurrentes, Tâches, Toutes, Terminées, liste),
             SearchView, HistoryView, TrashView, NotificationsView, SettingsView,
             AtlasView, KnowledgeView (/atlas/:id), ReviewView (/reviser),
             GoalsView (/objectifs), GoalView (/objectifs/:id),
             ResourcesView (/ressources), ResourceView (/ressources/:id),
             DashboardView (/tableau-de-bord : indicateurs et graphiques SVG sans bibliothèque)
  App.tsx    coque : navigation, barre haute, dispositions 1/2/3 panneaux
  sw.ts      service worker (cache versionné, navigation hors ligne, clic sur rappel)
  styles.css thèmes, papier, lignes, onglets, surligneur, ruban
```

## Dispositions (Fold7)
| Largeur | Disposition |
|---|---|
| < 600 px (plié ≈ 412) | une colonne ; navigation en tiroir ; fiche plein écran |
| 600–999 px (déplié ≈ 832) | navigation + liste ; une fois la fiche ouverte : liste + fiche |
| ≥ 1000 px | navigation + liste + fiche |

La tâche ouverte est dans l'URL (`?t=<id>`) : plier, déplier ou tourner l'écran conserve la vue et la fiche.

## Schéma de données (IndexedDB `byakugan-v2`, version 9 — 3 tables de synchronisation : `syncShadow`, `syncMeta`, `syncConflicts`)
| Table | Clé | Index | Contenu |
|---|---|---|---|
| `tasks` | `id` | listId, status, important, dueDate, seriesId, deletedAt, updatedAt | titre, horaire planner (`startTime` HH:MM, `durationMin`), type de pointage (`trackKind`), liste, description, statut (`todo`/`done`/`cancelled`/`archived`), importance, échéance (jour `AAAA-MM-JJ`), rappel (instant UTC ISO), récurrence, série, étapes, tags, résultat attendu/obtenu, ordre, horodatages, historique des reports, `deletedAt` (corbeille) |
| `lists` | `id` | groupId, order, goalId | titre, description, icône, couleur d'onglet, groupe, objectif principal (`goalId`, un seul), archivée, `system` (liste « Tâches » indestructible, id `tasks`) |
| `groups` | `id` | order | titre, ordre, replié |
| `days` | `${date}|${taskId}` | date, taskId | sélection Ma journée : ordre, retirée, décision d'arbitrage |
| `arbitrations` | `date` | — | journée arbitrée et heure de clôture |
| `notes` | `id` | taskId, updatedAt | plusieurs notes par tâche : titre, corps, type, épinglée, archivée |
| `files` | `id` | noteId, taskId, entryId | pièces jointes : nom, type, taille, contenu (Blob) |
| `knowledge` | `id` | domain, category, *tags, *taskIds, originTaskId, originNoteId, review.next, updatedAt | fiche ATLAS : champs de contenu, question/réponse, maîtrise, J0, tâche et note d'origine, tâches associées, plan de révision (`enabled`, `j0`, `step`, `next`, `retry`, `doneAt`, `cycle`), archivée |
| `reviews` | `id` | knowledgeId, date | historique : date, cycle, étape, date prévue, évaluation, réponse donnée, prochaine date |
| `goals` | `id` | state, deadline, updatedAt | objectif : titre, description, domaine, priorité, état (et état avant archivage), critères S/M/A/R/T, indicateur, unité, valeurs initiale et cible, début, échéance, ordre des listes, dates de réalisation et de clôture, bilan |
| `measures` | `id` | goalId, date | mesure : date, valeur, commentaire, instant de saisie, date de correction |
| `resources` | `id` | kind, category, *taskIds, *goalIds, updatedAt | ressource : nom, type (`tool`/`account`/`subscription`), logo (`files`) ou emoji, catégorie, description, utilité, liens, identifiant non secret, e-mail, statut, commentaire, tâches et objectifs associés, archivée ; `sub` pour un abonnement : offre, prix, devise, fréquence, souscription, prochain renouvellement, automatique, statut, rappel, lien de gestion, évaluations, prélèvements confirmés, tâche de renouvellement |
| `habits` | `id` | order, archived | habitude : titre, icône, couleur, type (`check`/`measure`), programmation (`daily`, `days` + jours, `every` + N), début, archivée, favorite (série de tâches : `important` de la tâche) |
| `trackLogs` | `${clé}|${date}` | key, date | pointage : clé (id d'habitude ou `s:${série}`), date, valeur 0–100, instant |
| `journals` | `id` | order, favorite | journal : titre, modèle (`daily`, `project`, `reading`, `trading`, `travel`, `checklist`, `free`), favori, archivé |
| `entries` | `id` | journalId, date, updatedAt | page : date, titre, blocs typés (`heading`, `text`, `field`, `number`, `checklist`, `mood`, `rating`, `quote`, `image`, `divider`), autocollants (émoji, position en %, rotation), favori |
| `vision` | `id` | order | post-it du vision board : texte, couleur, objectif lié |
| `metrics` | `id` | key, date | donnée perso horodatée : `weight`, `height`, `sleep`, `expenses`, `income`, `activity`, valeur, unité (devise pour l'argent), note |
| `settings` | `id` (`main`) | — | thème, texture, grand texte, fuseau (défaut `Africa/Abidjan`), heure d'arbitrage (défaut 21:00), notifications, préférences de tri, notifications lues |

## Règles du moteur
- **Échéance ≠ rappel** : l'échéance est un jour, le rappel un instant converti depuis le fuseau choisi.
- **Ma journée** : ajout et retrait sans jamais toucher à la tâche. Le changement de jour se fait à minuit dans le fuseau configuré, sans rechargement.
- **Arbitrage** : proposé à l'heure choisie, ou au lancement s'il reste une journée passée (7 jours au plus) sans décision. Quatre décisions possibles : reporter (vers demain ou une date ; l'échéance ne bouge que si on le demande), retirer, terminer, annuler. Chaque report est consigné dans l'historique de la tâche.
- **Récurrence** : terminer une occurrence crée la suivante avec un identifiant déterministe `${série}@${échéance}`. Une double validation ne crée donc jamais de doublon. Les dates passées sont sautées, les étapes réinitialisées et le rappel décalé.
- **Suggestions** : règles fixes (non terminées hier, échéance du jour, retards, importantes, récurrentes, récentes). Chaque tâche n'apparaît qu'une fois et rien n'est ajouté automatiquement.
- **Corbeille** : aucune purge automatique. Une tâche dont la liste a disparu est restaurée dans « Tâches ». La suppression définitive demande s'il faut garder les notes.
- **Écritures atomiques** : étapes et tags sont modifiés à partir de l'état enregistré, dans une transaction. Deux saisies rapides ne s'écrasent pas.
- **Notes** : le corps est un sous-ensemble de Markdown, analysé en arbre puis rendu en éléments React. Aucun HTML n'est injecté. Les liens n'acceptent que `https:` et `mailto:` ; les images ne pointent que vers des pièces jointes locales (`file:<id>`).
- **Révisions** : les étapes tombent à J0 + 1, 3, 7, 14 et 30 jours (non cumulés). Maîtrisé valide l'étape ; si sa date idéale est dépassée, la suivante est placée à aujourd'hui + l'écart prévu entre les deux étapes (rattrapage réaliste). Partiel ou Oublié : nouvel essai le lendemain sans perdre l'étape ; après Oublié, un nouveau cycle (nouveau J0) peut être relancé sur confirmation. Chaque évaluation est historisée. Après J+30 le cycle est terminé et peut être relancé.
- **Tâche « Réviser »** : identifiant déterministe `review-AAAA-MM-JJ`, donc une seule par jour.
- **Tracker** : un jour est « programmé » selon la règle de l'habitude, ou, pour une série récurrente, selon ses échéances et sa règle de récurrence. Non programmé → neutre (jamais « manqué »). Passé, programmé et non pointé → manqué ; aujourd'hui → à faire.
- **Journaux** : chaque modification de bloc relit la page dans une transaction (deux saisies rapides ne s'écrasent pas). Supprimer une page ou un journal supprime ses images.
- **KPI perso** : IMC = poids ÷ taille² avec la taille connue à la date de la pesée ; taux d'épargne mois par mois, seulement si revenus et dépenses du mois sont dans la même devise.
- **Connaissances durables** : supprimer définitivement une tâche ou une note supprime ses pièces jointes, jamais les connaissances qui en sont issues.
- **Objectifs** : la valeur actuelle est la dernière mesure (par date), sinon la valeur initiale. Progression réelle = (actuelle − initiale) / (cible − initiale) × 100, valable à la hausse comme à la baisse ; valeur réelle conservée, barre bornée ; initiale = cible → « configuration à corriger ». Progression des actions = terminées / éligibles dans les listes associées (hors annulées, corbeille, occurrences récurrentes futures ; terminées archivées incluses) ; sans tâche → « non calculable ». Les deux ne sont jamais combinées. Tout est recalculé à l'affichage à partir des données (requêtes réactives), donc après chaque modification.
- **Une liste, un objectif** : associer une liste à un objectif la retire du précédent (l'utilisateur en est informé). Associer, retirer, clôturer, archiver ou supprimer un objectif ne copie, ne déplace ni ne supprime aucune tâche. Une échéance dépassée est une information dérivée ; aucune clôture n'est automatique.


## Synchronisation (lot C, v3.5)

- **Local d'abord** : l'application fonctionne sans compte et hors ligne. Rien n'est envoyé tant que l'utilisateur ne s'est pas connecté **et** n'a pas activé la synchronisation sur l'appareil. Le client Supabase n'est chargé qu'à ce moment-là.
- **Notifications application fermée** (3.17) : `cron byk-notify` (chaque minute, seulement si un appareil est inscrit) → fonction `byk-notify` → `byk_push_data` (extrait minimal du compte) → `serverPushes` (`src/domain/serverPush.ts`, même calcul que l'application) → Web Push → `push` dans `src/sw.ts`. Journal `notification_log` (clé unique par compte : jamais deux envois), inscriptions `push_subscriptions` via `byk_push_subscribe`. Côté application : `src/sync/push.ts`.
- **Serveur** : projet Supabase `byakugan`. Table `public.objects` (un élément par ligne : `type` = `b3_<table>`, `natural_key` = `<table>:<clé locale>`, `data` en JSON, `rev` croissante). RLS `owner_id = auth.uid()` sur `objects`, `sync_ops`, `sync_conflicts` et le dossier `attachments/<uid>/` du stockage. Fonctions `byk_push` (fusion champ par champ, rejeu idempotent par `op_id`) et `byk_pull` (lecture par révision). Seule la clé **publique** est dans l'application.
- **Moteur** (`src/sync/engine.ts`) : chaque ligne locale a une « ombre », le dernier état connu du serveur. La différence ligne ↔ ombre donne les champs à envoyer, avec leur valeur de base. Un cycle lit d'abord ce qui a changé ailleurs, fusionne, puis envoie.
  - Champs différents modifiés sur deux appareils : les deux changements sont gardés.
  - Même champ modifié des deux côtés : la version de l'appareil est gardée et la différence est listée dans Paramètres › Compte, avec « Prendre l'autre version ».
  - Supprimé ailleurs mais modifié ici : la version modifiée est conservée sous un nouvel identifiant. Supprimé ici mais modifié ailleurs : l'élément est remis en place et signalé.
  - Pièces jointes : métadonnées dans `objects`, fichier dans le stockage privé `attachments/<uid>/<id>`.
  - Réglages : seuls les réglages partagés voyagent (fuseau, heure d'arbitrage, catégories, taux saisis, limite de révisions, vision board, devise) ; l'apparence reste propre à chaque appareil.
  - **Profil** (poids, sommeil, budget…) : jamais envoyé sans la case « Inclure mes données du Profil ».
- **Déclenchement** : au démarrage, au retour du réseau, au retour sur l'onglet, 2,5 s après une modification, chaque minute, et en temps réel (Realtime sur `objects`).
- **Changement de compte** sur un appareil : on repart de zéro côté synchronisation (ombres et curseur), sans jamais effacer les données locales.

## Ressources financières (v3.6)

- Base locale **version 8** : `finAccounts` (comptes), `finBalances` (soldes datés, un par compte et par jour), `finPoints` (notes des points hebdomadaires), `finItems` (bilan : `asset` possession, `debt` dette, `claim` créance, avec `payments`), `debtors` (profil de risque 1 à 5), `finMoves` (dépenses et revenus détaillés). Aucune donnée existante modifiée.
- Calculs purs dans `src/domain/finance.ts` : `balanceAt`, `wealthAt` (par devise), `spendBetween` (solde de départ + revenus − solde d'arrivée, début exclu, fin incluse, seulement les comptes avec un solde aux deux dates), `recoveryRate` (taux du profil × effet du retard), `convert` (taux saisis seulement), `sensitiveCheck`.
- Écritures dans `src/data/finance.ts` (transactions Dexie, contrôle anti-secrets sur chaque texte).
- Sauvegarde et restauration incluent les six tables.
- Synchronisation : types serveur `b3_finAccounts`, `b3_finBalances`, `b3_finPoints`, `b3_finItems`, `b3_debtors`, `b3_finMoves` (migration `v36_finance_types`, qui ne fait qu'étendre `byk_allowed_types()`). `FINANCE_TABLES` n'est envoyé qu'avec l'accord `includeFinance`, distinct de `includePersonal` (Profil) ; activer l'accord relit le compte depuis le début.

## Offre Pro et présentation (v3.6)

- `src/views/PremiumView.tsx` : formules (9 900 FCFA/an, 1 200 FCFA/mois), version actuelle `Free`, et `PremiumPrompt`, présenté une seule fois par appareil (`localStorage` `byk-pro-prompted`) 2 minutes après l'ouverture, sauf si un dialogue est déjà ouvert. Aucun paiement n'est branché.
- `src/ui/Scenery.tsx` : paysage SVG aux couleurs du thème (bannières : accueil, compte, Pro).
- Décor des cartes : `::after` masqué par un paysage SVG (`--art-mask`), coloré par `--tone` ou `--accent`, sous le contenu (`isolation: isolate`), désactivable (`data-cardart`).
- `LineChart` : aire en dégradé (`linearGradient`), grille et valeurs sur l'axe ; `BarChart` : `highlightLast`, `axisFmt`.
- CSP : `img-src` autorise `https://*.googleusercontent.com` (photo du compte Google).

## Version 3.7

- Base locale **version 9** : `vault` (métadonnées) et `vaultFiles` (fichiers) — synchronisées seulement avec l'accord `vaultSync` (3.14), exportées seulement avec `buildBackup({ vault: true })` ; une restauration sans coffre laisse le coffre en place.
- Pièces jointes de tâche : table `files` (`noteId` vide, `taskId` renseigné) ; synchronisées comme les autres pièces jointes si la synchronisation est active.
- `JournalEntry.annotations` (passage, commentaire, couleur) ; `FinItem.icon` et `FinItem.photo` (data URL JPEG ≤ 250 Ko, validée).
- `domain/tracker` : `dayRun`, `globalStreak`, `weekRuns`, `seriesHealth`. `domain/report` : `buildReport`, `reportJson`, `reportMarkdown`.
- Administration : migration `v37_admin` — `byk_private.admins` (RLS activé, aucune politique : illisible par l'API), `byk_is_admin()` et `byk_admin_stats()` en `security definer`, exécutables par `authenticated` seulement, statistiques agrégées uniquement. L'adresse administrateur n'est pas dans le code client.
- Routes : `/bienvenue`, `/connexion` (hors coque), `/coffre`, `/rapport`. Redirection d'authentification : `/connexion`.
