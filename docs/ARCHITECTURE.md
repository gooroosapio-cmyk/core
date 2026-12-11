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
             backup.ts (export/import, reprise V1), hooks.ts, save.ts
  domain/    dates.ts (fuseau, périodes), recurrence.ts, views.ts (filtres, tri,
             suggestions, arbitrage, recherche), notifications.ts — logique pure, testée
  ui/        primitives (Icon, Dialog, Menu, toasts, AutoField), TaskRow, TaskDetail,
             QuickAdd, Notes, ListDialogs, nav (tâche ouverte dans l'URL)
  views/     MyDay, ListView (Important, Planifié, Tâches, Toutes, Terminées, liste),
             SearchView, HistoryView, TrashView, NotificationsView, SettingsView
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

## Schéma de données (IndexedDB `byakugan-v2`, version 1)
| Table | Clé | Index | Contenu |
|---|---|---|---|
| `tasks` | `id` | listId, status, important, dueDate, seriesId, deletedAt, updatedAt | titre, liste, description, statut (`todo`/`done`/`cancelled`/`archived`), importance, échéance (jour `AAAA-MM-JJ`), rappel (instant UTC ISO), récurrence, série, étapes, tags, résultat attendu/obtenu, ordre, horodatages, historique des reports, `deletedAt` (corbeille) |
| `lists` | `id` | groupId, order | titre, description, icône, couleur d'onglet, groupe, archivée, `system` (liste « Tâches » indestructible, id `tasks`) |
| `groups` | `id` | order | titre, ordre, replié |
| `days` | `${date}|${taskId}` | date, taskId | sélection Ma journée : ordre, retirée, décision d'arbitrage |
| `arbitrations` | `date` | — | journée arbitrée et heure de clôture |
| `notes` | `id` | taskId, updatedAt | plusieurs notes par tâche : titre, corps, type, épinglée, archivée |
| `settings` | `id` (`main`) | — | thème, texture, grand texte, fuseau (défaut `Africa/Abidjan`), heure d'arbitrage (défaut 21:00), notifications, préférences de tri, notifications lues |

## Règles du moteur
- **Échéance ≠ rappel** : l'échéance est un jour, le rappel un instant converti depuis le fuseau choisi.
- **Ma journée** : ajout et retrait sans jamais toucher à la tâche. Le changement de jour se fait à minuit dans le fuseau configuré, sans rechargement.
- **Arbitrage** : proposé à l'heure choisie, ou au lancement s'il reste une journée passée (7 jours au plus) sans décision. Quatre décisions possibles : reporter (vers demain ou une date ; l'échéance ne bouge que si on le demande), retirer, terminer, annuler. Chaque report est consigné dans l'historique de la tâche.
- **Récurrence** : terminer une occurrence crée la suivante avec un identifiant déterministe `${série}@${échéance}`. Une double validation ne crée donc jamais de doublon. Les dates passées sont sautées, les étapes réinitialisées et le rappel décalé.
- **Suggestions** : règles fixes (non terminées hier, échéance du jour, retards, importantes, récurrentes, récentes). Chaque tâche n'apparaît qu'une fois et rien n'est ajouté automatiquement.
- **Corbeille** : aucune purge automatique. Une tâche dont la liste a disparu est restaurée dans « Tâches ». La suppression définitive demande s'il faut garder les notes.
- **Écritures atomiques** : étapes et tags sont modifiés à partir de l'état enregistré, dans une transaction. Deux saisies rapides ne s'écrasent pas.
