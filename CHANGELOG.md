# Journal des versions

## 0.2.0 — 7 décembre 2026 — Lot 1 (noyau quotidien)
- FOCUS : perspectives Action et Orbite ; disponibilité du moment ; mission principale + 2 secondaires classées selon PIL-01…04 avec raisons visibles ; épinglage jamais déplacé, épinglage périmé signalé ; arbitrage quand plusieurs échéances réelles sont urgentes ; actions exclues (bloquées, prérequis non faits) listées avec leur motif ; échéances à 7 jours ; écran de bienvenue sans donnée pré-remplie.
- Actions : création (titre seul obligatoire), brouillon/activation, impact, priorité, échéance réelle ou indicative, date planifiée distincte, durées estimée et minimale, prérequis sans cycle, preuve exigée, statuts (bloquée, reportée, annulée, réouverture avec motif), historique, sessions manuelles datées.
- PLONGÉE : minuteur stocké en segments dans IndexedDB (reprend après fermeture, rechargement ou pliage), pause/reprise, alerte de durée anormale, une seule session active.
- Clôture : complet / partiel / abandonné ; seul « complet » termine l'action ; preuve déclarée obligatoire si exigée ; prochaine étape obligatoire si partiel ; durée corrigeable (mesurée conservée) ; tri proposé des pensées capturées pendant la session (PIL-07).
- Bilan du jour : faits calculés (sessions, minutes, actions terminées, captures) et champs déclaratifs facultatifs, brouillon ou validation.
- SCAN : recherche locale hors ligne insensible aux accents, filtres type/pilier/date/corbeille, « retirer les filtres » quand rien n'est trouvé.
- SAS : classement (à explorer, à agir, différé, archivé), onglet « Classées », conversion en action brouillon reliée (relation `ASSOCIE_A`), original conservé ; ÉCLAIR accepte type et pilier facultatifs.
- Icônes du pack V2 ; navigation : Actions, PLONGÉE, SCAN (rail), Actions et SAS (barre inférieure), bouton de recherche en tête.

## 0.1.0 — 7 décembre 2026 — Lot 0 (fondations)
- Schéma Supabase : magasin d'objets, journal d'idempotence, conflits, RLS, fonctions `byk_push` / `byk_pull`.
- Base locale IndexedDB par compte, file d'opérations persistante, brouillons.
- Moteur de synchronisation PUSH/ACK/PULL/RETRY/CONFLICT/RECONCILIATION, déclencheurs multiples.
- Écran de conflits avec résolution.
- Authentification email/mot de passe, récupération, mode local hors ligne pour un compte déjà ouvert.
- PWA installable : manifeste, icônes, service worker, navigation hors ligne, mise à jour à la demande.
- Coquille adaptative (barre inférieure / rail), ÉCLAIR (capture), SAS (liste/détail, clarification, corbeille, purge), FOCUS minimal.
- Réglages : 6 thèmes, texture, texte agrandi, protection du stockage, export JSON complet.
- Renommage des organes (FOCUS, HORIZON, CORTEX, FORGE, PULSE, PRISME…).
- Tests : unitaires, SQL, e2e de synchronisation, fumée navigateur hors ligne.
