# Fonctionnalités, limites et suite

## Disponible (v2.0.0)
- Ma journée datée : ajout rapide, ordre manuel, suggestions à règles fixes, arbitrage du soir (bandeau + dialogue, 4 décisions), sections Reportées et Terminées.
- Listes intelligentes : Important, Planifié (En retard / Aujourd'hui / Demain / Cette semaine / Plus tard + rappels), Toutes, Terminées, Tâches.
- Listes personnalisées et groupes : icône, couleur d'onglet, description, archivage, duplication, suppression vers la corbeille, ordre.
- Tâches : étapes, importance, échéance, rappel distinct, récurrences (quotidienne, jours ouvrés, hebdo, mensuelle, annuelle, personnalisée), tags, description, notes multiples typées, résultat attendu/obtenu, annulation, archivage, duplication, déplacement, historique des reports.
- Tri par liste (manuel, importance, échéance, création, alphabétique, Ma journée, statut) et affichage ou masquage des terminées.
- Recherche globale sans accents ; historique ; corbeille sans purge automatique.
- Centre de notifications interne (rappels, échéances, retards, arbitrage).
- Notifications de l'appareil pendant que l'application est ouverte.
- Export JSON complet et CSV (tableur) ; restauration avec avertissement et export préalable automatique.
- Reprise V1 en lecture seule : audit, export brut, import des actions et pensées dans « Reprise V1 », sans doublon.
- 7 thèmes, texture papier, grand texte, mouvement réduit respecté.
- PWA installable, hors ligne, mise à jour proposée.
- Dispositions 1/2/3 panneaux, continuité au pliage.

## Limites connues
- **Données sur un seul appareil** : pas de compte ni de synchronisation. Effacer les données du navigateur efface tout, d'où l'importance des exports réguliers. Pour réduire ce risque, l'application demande au navigateur de rendre le stockage persistant.
- **Rappels** : pas de serveur de push. Une notification de l'appareil ne s'affiche que si l'application est ouverte ; sinon le rappel apparaît dans le centre de notifications à l'ouverture.
- **Notes** : texte simple (listes et cases en syntaxe texte). L'éditeur enrichi, les images et les pièces jointes viendront en phase 3.
- Pas de glisser-déposer : l'ordre se change par Monter/Descendre (accessible au clavier et au lecteur d'écran).
- Testé dans Chromium (Playwright) aux tailles Fold7. **Pas encore testé sur un Fold7 physique.**

## Phases restantes (cahier des charges)
3. ATLAS (connaissances) et révisions espacées J+1/3/7/14/30, éditeur de notes enrichi.
4. Objectifs SMART (deux progressions distinctes).
5. Ressources et abonnements (FCFA). Ces fiches ne stockent jamais de mots de passe, phrases de récupération, codes MFA ni clés API.
6. Passerelles de prompts IA (copie manuelle, aucune transmission automatique).
7. Volet sécurité : comptes Supabase, synchronisation, push serveur. Au préalable, corriger l'avertissement RLS sur `byk_private.push_keys` du projet Supabase.
