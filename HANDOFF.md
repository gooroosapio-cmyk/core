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
- Supabase : projet `byakugan` (`jupdwgskmfpgrffbhctt`), migrations 0001–0002 appliquées.
- Variables : `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (voir `.env.example`).
- Branche de travail : voir l'historique git.

## Prochaine étape
Lot 4 (PRISME : six piliers, bilans, Finance/Body P0 ; CODEX R01–R10, R10 prérempli à confirmer ; NEXUS export Markdown + JSON et import de réponse ; ENGRAM essentiel ; notifications push serveur, y compris les rappels de routine déjà saisis dans `routine.reminder`) — voir ROADMAP.md.

Repères : logique pure et testée dans `src/domain/` (`priority`, `goal`, `revision`, `rhythm`) ; flux qui écrivent dans `src/core/` (`sessions`, `triage`, `cortex`, `horizon`, `links`, `pulse`, `forge`). Les occurrences de routine passent par `recordOccurrence` / `logQuotaEvent` (clés métier `occ:…`) ; ne jamais stocker d'état calculé (dû, inconnu, série, taux). Les tests navigateur fixent l'horloge (`page.clock.setFixedTime`) : ne pas utiliser d'avance relative en heures, qui dépend de l'heure d'exécution.
