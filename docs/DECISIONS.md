# Registre des décisions techniques

| # | Date | Décision | Raison | Alternatives écartées |
|---|---|---|---|---|
| D01 | 2026-12-07 | Vite + React + TS, SPA statique | Hors ligne d'abord, pas de rendu serveur utile, portabilité | Next.js (complexité serveur inutile) |
| D02 | 2026-12-07 | IndexedDB via Dexie, une base par compte | Durable, transactionnel, séparation des comptes | localStorage (interdit), OPFS/SQLite WASM (plus lourd) |
| D03 | 2026-12-07 | Magasin d'objets générique `objects(data jsonb)` | Un seul pipeline de synchro, évolutivité | Une table SQL par entité (28 tables × synchro) |
| D04 | 2026-12-07 | Fusion champ par champ côté serveur, révision serveur monotone | Pas de perte silencieuse, indépendance de l'horloge appareil | Dernier écrit gagne (interdit par le mandat), CRDT (surdimensionné) |
| D05 | 2026-12-07 | Journal `sync_ops` pour l'idempotence | Rejeu sûr après accusé perdu | Déduplication heuristique |
| D06 | 2026-12-07 | UUID v5 pour les objets métier uniques + index unique `natural_key` | Pas de doublon d'occurrence entre appareils hors ligne | Fusion a posteriori |
| D07 | 2026-12-07 | Verrou consultatif par compte dans `byk_push` | Curseur de PULL fiable (révisions visibles dans l'ordre) | Horodatage (trous possibles) |
| D08 | 2026-12-07 | Suppression définitive = marqueur `deleted` + contenu effacé ; corbeille = `trashedAt` | Pas de réapparition, purge réelle, corbeille réversible | Suppression physique (réapparition par copie ancienne) |
| D09 | 2026-12-07 | Supabase Free + export JSON | Décision du propriétaire (coût) | Pro (25 $/mois) |
| D10 | 2026-12-07 | Région eu-west-3 (Paris) | Latence la plus proche d'Abidjan parmi les régions proposées | — |
| D11 | 2026-12-07 | Polices du pack en sous-ensembles WOFF2 | 85 Ko au lieu de 1,6 Mo | TTF/OTF complets |
| D12 | 2026-12-07 | Libellés renommés, identifiants internes inchangés | Traçabilité avec le cahier des charges | Renommer partout |
| D13 | 2026-12-07 | Service worker enregistré au démarrage (avant connexion) | Ouverture hors ligne garantie après la première visite | Enregistrement après connexion (défaut détecté en test) |
| D14 | 2026-12-07 | Minuteur = segments horodatés stockés, pas un compteur en mémoire | Reprise après fermeture, pliage ou mise à jour ; durée mesurée vérifiable | Compteur JS (perdu à la fermeture) |
| D15 | 2026-12-07 | Mission proposée recalculée à chaque affichage ; seul le choix explicite (épinglage, disponibilité) est stocké | Pas d'objet fantôme, pas de conflit de synchro sur une simple proposition | Stocker chaque proposition |
| D16 | 2026-12-07 | Conversion pensée → action en brouillon + objet `relation` | Une capture ne crée jamais d'obligation ; traçabilité de l'origine | Action active directe |
| D17 | 2026-12-07 | Échéancier de révision dérivé (J0 + tentatives), sans objet « révision » stocké | Aucun doublon d'échéance entre appareils hors ligne, jalons futurs ancrés à J0 par construction, historique = tentatives | Matérialiser 5 objets par concept (doublons et conflits possibles) |
| D18 | 2026-12-07 | Mesures et résultats en objets séparés (`measure`, `proof`) plutôt qu'en tableau dans l'objectif | Deux appareils peuvent ajouter une mesure sans conflit de champ | Tableau `measures[]` (conflit à chaque ajout concurrent) |
| D19 | 2026-12-07 | Niveau démontré calculé, jamais stocké | Recalcul automatique à l'invalidation d'une preuve (T30) | Champ stocké à maintenir |
| D20 | 2026-12-07 | Barre inférieure : FOCUS, CORTEX, SAS, Plus | Cadrage UI/UX (PILOT, ATLAS, IDEAS, Plus) ; SAS tient la place de FORGE jusqu'au Lot 3 | Actions en barre inférieure (Lot 1) |
| D21 | 2026-12-07 | Occurrences de routine dérivées de la règle ; seules les saisies sont stockées, sous une clé métier unique | Aucun objet fantôme, aucune occurrence en double entre appareils, « inconnu » distinct de « manqué » | Générer les occurrences à l'avance (doublons, purge à chaque changement de règle) |
| D22 | 2026-12-07 | Règle de routine versionnée (`versions[]`, effet au plus tôt demain) ; l'indice de version fait partie de la clé du créneau | Pas d'effet rétroactif (T23) ; les saisies passées restent attachées à leur règle | Écraser la cadence (réécrit l'historique) |
| D23 | 2026-12-07 | Quota hebdomadaire = séances en objets séparés | Deux appareils peuvent ajouter une séance sans conflit de champ (même principe que D18) | Compteur dans un objet hebdomadaire |
| D24 | 2026-12-07 | Décision consignée = copie `frozen` du raisonnement + refus des modifications ; réexamens en objets `review` ; révision = nouvelle décision liée `REEXAMINE` | Le raisonnement d'origine n'est jamais réécrit, même par une fusion de synchro sur un autre champ | Historique de versions dans la décision |
| D25 | 2026-12-07 | Barre inférieure : FOCUS, CORTEX, FORGE, Plus ; SAS et PULSE dans Plus | Cadrage UI/UX (PILOT, ATLAS, IDEAS, Plus) ; remplace D20 | Garder SAS en barre inférieure |
| D26 | 2026-12-07 | Domaines CORTEX et collections FORGE en texte libre avec suggestions des valeurs déjà saisies | Décision de cadrage : seuls les principes R10 sont préremplis | Liste de domaines prédéfinie (retirée) |
