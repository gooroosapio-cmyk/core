# Reprise du développement

## Lire d'abord
1. `PROJECT_CONTEXT.md` (décisions, noms), 2. `SYNC_PROTOCOL.md`, 3. `DATA_MODEL.md`, 4. `ROADMAP.md`, 5. le cahier des charges V1 (fourni par le propriétaire, non versionné ici).

## Règles à ne pas casser
- Toute écriture passe par `Repo` (objet + opération dans une transaction). Jamais d'écriture directe dans `objects` hors moteur de synchro.
- Pas de `updatedAt` ni de champ calculé dans les patchs (faux conflits).
- Objets métier uniques (occurrences, jalons de révision) : `create(type, data, { naturalKey })`.
- Valeur inconnue = absente/`null`, jamais 0. Pas de donnée fictive dans la base personnelle.
- Nouveau type d'objet : l'ajouter à `OBJECT_TYPES` **et** à `byk_allowed_types()` par une nouvelle migration.
- Toute migration : nouveau fichier daté dans `supabase/migrations/`, testé par `npm run test:sql`, puis appliqué au projet.
- Libellés affichés : uniquement dans `src/core/labels.ts`.
- `npm run test:all` doit rester vert avant chaque push.

## Environnements
- Supabase : projet `byakugan` (`jupdwgskmfpgrffbhctt`), migrations 0001–0008 appliquées (0005 = bucket `attachments` ; 0006 = type `cycle` ; 0007 = publication Realtime de `objects` ; 0008 = type `collection`), fonction `byk-notify` déployée (version 2).
- Variables : `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (voir `.env.example`).
- Branche de travail : voir l'historique git.

## Prochaine étape
Lots 0 à 5, compléments (v0.7.0) et compléments restants (v0.8.0) livrés. Suite : recette sur le Fold7 physique (liste en fin de TEST_REPORT.md), puis P1 de ROADMAP.md.

v0.8.0 : collections `src/core/collections.ts`, `src/pages/CollectionsPage.tsx`, `src/ui/CollectionsSection.tsx` (rubrique ajoutée à `LinksPanel`) ; graphe `src/domain/graph.ts` (pur) et `src/pages/GraphPage.tsx` ; archive `src/core/archive.ts` (ZIP stocké maison) ; faits figés `savePeriodReview`/`reviewFacts` dans `src/core/prisme.ts` ; niveau démontré partagé `conceptEvidence` (`src/core/cortex.ts`) ; règle adaptative `adaptiveRuleOf`/`adapt` dans `src/domain/revision.ts` et `setRevisionRule` dans `src/core/cortex.ts`.

Cycles : logique pure dans `src/domain/cycle.ts`, flux dans `src/core/cycle.ts`, écran `src/pages/CyclePage.tsx` ; les faits de période sont dans `periodFacts` (`src/core/prisme.ts`), partagés avec les bilans hebdomadaire et mensuel. Temps réel : `src/sync/realtime.ts` (signal seulement).

Import/restauration (Lot 5) : `src/core/importer.ts` (`planImport` ne fait que lire, `applyImport` écrit dans une transaction via `repo.batch`). Pièces jointes : `src/core/attachments.ts` ; `flushUploads` est appelé après chaque synchro dans `AppContext`. Tests navigateur : `tests/browser/fixture.mjs` fabrique une sauvegarde synthétique marquée `[TEST]` (jamais dans la base personnelle).

Notifications (Lot 4) : la logique d'envoi est dans `src/domain/notify.ts`. Après toute modification de `notify.ts`, `rhythm.ts`, `revision.ts` ou `dates.ts`, lancer `bash scripts/sync-edge.sh` puis redéployer la fonction `supabase/functions/byk-notify`. Le cron `byk-notify` (toutes les 15 min) et le secret Vault sont créés par la migration `20261207000004_push_server.sql`.

Repères : logique pure et testée dans `src/domain/` (`priority`, `goal`, `revision`, `rhythm`) ; flux qui écrivent dans `src/core/` (`sessions`, `triage`, `cortex`, `horizon`, `links`, `pulse`, `forge`). Les occurrences de routine passent par `recordOccurrence` / `logQuotaEvent` (clés métier `occ:…`) ; ne jamais stocker d'état calculé (dû, inconnu, série, taux). Les tests navigateur fixent l'horloge (`page.clock.setFixedTime`) : ne pas utiliser d'avance relative en heures, qui dépend de l'heure d'exécution.
