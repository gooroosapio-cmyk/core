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
| D27 | 2026-12-08 | Variables PRISME calculées à la lecture depuis les objets existants ; seules les mesures manuelles sont stockées (`measure`) | Une seule source de vérité, recalcul automatique après correction, aucun conflit de synchro sur un agrégat | Stocker des séries quotidiennes |
| D28 | 2026-12-08 | Aucune variable active par défaut ; « recommandé » n'est qu'une indication | Décision de cadrage : seuls les principes R10 sont préremplis | Activer la sélection recommandée |
| D29 | 2026-12-08 | Principes R10 affichés comme propositions, enregistrés seulement à la confirmation (clé métier `r10:proposal:i`) | Ne jamais pré-enregistrer une donnée personnelle non confirmée ; confirmation idempotente entre appareils | Insérer les 7 principes au premier lancement |
| D30 | 2026-12-08 | NEXUS : application des propositions en brouillon, clé métier `core:<réponse>:<proposition>`, aucune modification d'objet existant | Import rejouable sans doublon ; une IA ne réécrit jamais une donnée validée | Appliquer les « updates » de CORE |
| D31 | 2026-12-08 | Clés VAPID générées par la fonction serveur et stockées dans `byk_private` ; secret d'appel du cron dans Vault | Aucune clé privée ne transite par le client, GitHub ou l'assistant | Clés générées localement et copiées en secrets |
| D32 | 2026-12-08 | Planificateur de rappels pur (`src/domain/notify.ts`) copié dans la fonction par `scripts/sync-edge.sh` | Même logique testée côté application et côté serveur | Réécrire la logique en Deno |
| D33 | 2026-12-08 | Charge utile push générique (titre et phrase neutres, lien) ; dédoublonnage par insertion préalable dans `notification_log` | Aucun contenu personnel chez le service push ; un rappel n'est envoyé qu'une fois même si deux exécutions se chevauchent | Titre de la routine dans la notification |
| D34 | 2026-12-08 | Passage du cron toutes les 15 min, fenêtre d'envoi de 30 min après l'heure choisie | Coût nul sur le plan Free, tolérance aux retards ; l'interface ne promet pas l'heure exacte | Envoi à la minute (non garanti par la plateforme) |
| D35 | 2026-12-08 | Import = simulation complète (plan) puis application en une transaction via `Repo` | Aperçu fidèle, rien d'écrit avant confirmation ; les changements partent par la synchro normale | Écriture directe dans la base locale |
| D36 | 2026-12-08 | Aucun mode d'import ne supprime ; purgés jamais ressuscités ; relations orphelines ignorées | Une restauration ne doit pas détruire ni faire réapparaître | Mode « remplacer tout » |
| D37 | 2026-12-08 | Restauration sur un compte synchronisé : différence avec le serveur = conflit, pas d'écrasement | UX-14 ; la version serveur peut être plus récente que la sauvegarde | Forcer la version de la sauvegarde |
| D38 | 2026-12-08 | Autre compte : identifiants UUID v5 déterministes, références réécrites | Second import sans doublon ; pas de collision avec l'autre compte | UUID aléatoires (doublons au réimport) |
| D39 | 2026-12-08 | Pièces jointes : fichier local d'abord (`blobs`), envoi après synchro dans un bucket privé cloisonné par compte ; suppression distante avant la fiche | Fonctionne hors ligne ; pas de fichier orphelin côté serveur | Fichier en base64 dans `data` (limite 256 Ko, synchro lourde) |
| D40 | 2026-12-08 | Fichiers exclus de l'export JSON | Taille et Supabase Free ; l'export reste ouvrable | Archive ZIP (à envisager plus tard) |
| D41 | 2026-12-08 | Écrans secondaires chargés à la demande ; FOCUS, SAS, Réglages, Synchronisation et Plus dans le paquet initial | Démarrage plus rapide ; les écrans essentiels restent disponibles hors ligne immédiatement | Tout dans un seul paquet |
| D42 | 2026-12-08 | SAS paginé par 50 pensées (plus récentes d'abord) | Page de 36 000 px avec des milliers de pensées | Défilement infini |
| D43 | 2026-12-09 | Cycle = nouveau type `cycle` ; objectif rattaché par `goal.cycleId` | O40 est un objet du cahier des charges ; un champ sur l'objectif évite les conflits de tableau | Cycle en `journal` ; liste `goalIds` dans le cycle |
| D44 | 2026-12-09 | Phases = calendrier indicatif ; aucune règle ne dépend de la phase | §3.3 : ne rien bloquer, ne présumer aucun progrès | Jalons obligatoires par phase |
| D45 | 2026-12-09 | Décisions du bilan de cycle consignées, appliquées seulement par la revue de l'objectif | Une seule porte d'entrée pour changer cible/échéance/statut, historique garanti | Appliquer depuis le bilan |
| D46 | 2026-12-09 | Faits du bilan de cycle figés à la validation, versions conservées | T34 : une correction ultérieure actualise les calculs sans réécrire le bilan validé | Recalcul permanent |
| D47 | 2026-12-09 | Fichier de preuve joint à l'action (et référencé par la preuve) | Visible là où l'on consulte l'action, sans nouvel écran | Pièce jointe de l'objet `proof` (invisible) |
| D48 | 2026-12-09 | Clôture : session écrite en dernier | L'écran de clôture reste affiché jusqu'à la fin des écritures | Transaction unique (le fichier est haché hors transaction) |
| D49 | 2026-12-09 | Séance Body → occurrence sur case explicite ; niveau déduit seulement si l'unité est la minute | Ne jamais inventer une quantité ni écraser une saisie | Comptage automatique de toute séance |
| D50 | 2026-12-09 | Temps réel = signal de PULL, contenu ignoré | Une seule logique de fusion et de conflit | Appliquer les lignes reçues |
| D51 | 2026-12-09 | Glisser-déposer HTML + boutons Monter/Descendre | Souris, clavier et doigt couverts ; renumérotation limitée à la colonne d'arrivée | Bibliothèque de glisser-déposer |
| D52 | 2026-12-08 | Collections : liste `items[]` portée par la collection | Un objet dans N collections sans toucher l'objet ; ordre manuel natif ; conflit visible si deux appareils modifient la même collection | Champ `collections[]` sur chaque objet (écrit dans des objets de tout type) ; relation dédiée |
| D53 | 2026-12-08 | Graphe : SVG radial maison, 2 niveaux, liste texte équivalente | Hors ligne, léger, accessible au clavier, aucun calcul de force | Bibliothèque de graphe (poids, accessibilité) |
| D54 | 2026-12-08 | KNO04/DIS04 : valeurs à date, sans historique reconstitué | Pas de série fictive ; l'historique des niveaux exigerait de rejouer les preuves | Reconstitution quotidienne |
| D55 | 2026-12-08 | Bilans hebdo/mensuel : faits figés au moment de la validation, versions conservées | Même règle que le bilan de cycle (T34) ; une correction ultérieure n'altère pas ce qui a été validé | Recalcul permanent |
| D56 | 2026-12-08 | Archive : ZIP sans compression écrit et lu par l'application | Standard (ouvrable partout), sans dépendance, CRC + SHA-256 | Bibliothèque ZIP ; format maison |
| D57 | 2026-12-08 | Règle adaptative : seulement le prochain jalon, bornée avant le suivant, depuis la date d'activation, versionnée, désactivée par défaut | P1 « sans réécrire l'historique » ; effet limité et explicable | Recalcul de tous les intervalles futurs ; algorithme de type SM-2 |
| D58 | 2026-12-08 | Réglage `revision` reconnu côté serveur par sa forme (`adaptive`, `since`) | La fonction serveur ne lit pas les clés métier | Colonne supplémentaire |
