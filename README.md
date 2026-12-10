# BYAKUGAN

Système nerveux numérique personnel : PWA hors ligne d'abord, synchronisée entre appareils via Supabase.

> Voir clairement. Comprendre profondément. Agir délibérément.

## Démarrage

```bash
npm install
cp .env.example .env.local   # renseigner l'URL Supabase et la clé publiable
npm run dev                  # http://localhost:5173
```

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` | Vérification des types + build de production (`dist/`, service worker inclus) |
| `npm test` | Tests unitaires (dépôt local) |
| `npm run test:sql` | Règles SYN et isolation des comptes sur un PostgreSQL local jetable |
| `npm run test:e2e` | Scénarios de synchronisation bout en bout (2 appareils simulés + vraies fonctions SQL) |
| `npm run test:all` | Les trois |
| `node tests/browser/offline-smoke.mjs` | Fumée navigateur hors ligne (nécessite `npx vite preview --port 4173`) |

Les tests SQL et e2e exigent les binaires PostgreSQL (`/usr/lib/postgresql/*/bin`).

## Base de données

Migrations versionnées dans `supabase/migrations/`. Application : `supabase db push` (CLI) ou éditeur SQL du tableau de bord, dans l'ordre des noms de fichiers.

## Documentation

| Document | Contenu |
|---|---|
| [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) | Vision, décisions de cadrage, glossaire des noms |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Choix techniques et justification |
| [DATA_MODEL.md](DATA_MODEL.md) | Modèle de données |
| [SYNC_PROTOCOL.md](SYNC_PROTOCOL.md) | Moteur de synchronisation |
| [SECURITY.md](SECURITY.md) | Authentification, isolation, limites |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | Tokens, polices, mise en page Fold |
| [TEST_REPORT.md](TEST_REPORT.md) | Résultats de recette |
| [CHANGELOG.md](CHANGELOG.md) | Historique des versions |
| [ROADMAP.md](ROADMAP.md) | Livré / restant |
| [HANDOFF.md](HANDOFF.md) | Reprise par un autre développeur ou assistant |
| [docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md) | Sauvegarde et restauration |
| [docs/GUIDE_FOLD7.md](docs/GUIDE_FOLD7.md) | Guide utilisateur Galaxy Z Fold7 |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Registre des décisions techniques |
