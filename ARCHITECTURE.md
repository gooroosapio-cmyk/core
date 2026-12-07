# Architecture

```
Navigateur / PWA installée
 ├─ UI React (src/pages, src/ui)  ── lit IndexedDB en direct (dexie-react-hooks)
 ├─ Dépôt local (src/db/repo.ts)  ── écrit objet + opération dans UNE transaction
 ├─ IndexedDB par compte (Dexie)  ── objects · outbox · conflicts · meta · drafts
 ├─ Moteur de synchro (src/sync)  ── PUSH → ACK → PULL, RETRY, CONFLICT, RECONCILIATION
 └─ Service worker (src/sw.ts)    ── cache applicatif versionné, navigation hors ligne
            │ HTTPS (clé publiable + JWT utilisateur)
            ▼
Supabase (Postgres + Auth)
 ├─ public.objects         magasin d'objets, RLS owner_id = auth.uid()
 ├─ public.sync_ops        journal d'idempotence
 ├─ public.sync_conflicts  versions divergentes conservées
 └─ byk_push / byk_pull    fonctions RPC (security invoker, sérialisées par compte)
```

## Choix et justification

| Choix | Raison | Impact |
|---|---|---|
| **Vite + React + TypeScript** (pas Next.js) | Application 100 % cliente hors ligne : aucun rendu serveur utile ; build statique simple ; portable (n'importe quel hébergeur statique) | Stabilité, portabilité, coût nul côté serveur |
| **IndexedDB via Dexie** | Stockage durable des PWA, transactions, index ; requêtes réactives | Fonctionnement hors ligne réel |
| **Magasin d'objets générique** (`objects` + `data jsonb`) | Un seul pipeline de synchro pour 28 types ; évolutions de schéma métier sans migration SQL à chaque champ ; export trivial | Validation métier côté client (TypeScript) + contrôles serveur (type, taille, propriétaire) |
| **Fusion champ par champ côté serveur** | Le serveur est l'arbitre des révisions ; ne dépend pas de l'horloge du téléphone | Aucune perte silencieuse |
| **Identifiants déterministes (UUID v5)** pour les objets métier uniques | Deux appareils hors ligne créent la même occurrence → même identifiant | Pas de doublon d'occurrence / jalon de révision |
| **Supabase** (Auth + Postgres) | Authentification, RLS, sauvegarde distante, SQL standard exportable | Données récupérables hors Supabase (Postgres standard + export JSON) |
| **Vercel** (hébergement statique) | Déploiement continu depuis GitHub, HTTPS | Remplaçable par tout hébergeur statique |
| **vite-plugin-pwa (injectManifest)** | Service worker personnalisable (push au Lot 4) | Mises à jour contrôlées par l'utilisateur |

## Arborescence
```
src/core     types, libellés, contexte applicatif, export
src/db       base locale (Dexie) et dépôt
src/sync     moteur, transports (Supabase / tests)
src/auth     client Supabase, écran de connexion
src/ui       coquille, capture, badges, préférences, styles
src/pages    écrans
supabase/migrations   SQL versionné
tests        unitaires, SQL, e2e synchro, navigateur
```

## Déclencheurs de synchronisation
Ouverture, retour du réseau (`online`), retour au premier plan (`visibilitychange`), 1,5 s après une écriture, toutes les 60 s, bouton manuel, renouvellement de session. Aucune dépendance à Background Sync.
