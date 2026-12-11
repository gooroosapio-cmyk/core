# Rapport de tests — v2.0.0

## Tests unitaires (`npm test`) — 22/22 réussis
Moteur testé sur IndexedDB simulée (fake-indexeddb) :
- Ma journée datée et changement de jour.
- Arbitrage : report sans modifier l'échéance, report avec échéance, retirer, terminer, annuler, clôture, arbitrage en attente d'une journée passée.
- Récurrences : double validation sans doublon, jours ouvrés, fin de mois, saut des dates passées.
- Planifié par période, suggestions sans doublon, tri non destructif.
- Recherche sans accents (étapes, notes), exclusion de la corbeille, tags.
- Fuseau Africa/Abidjan : conversion des rappels.
- Corbeille et restauration (y compris liste disparue), suppression de liste et de groupe, déplacement, purge avec ou sans notes.
- Export/restauration aller-retour, correspondance V1.
- **Saisie rapide simultanée** : étapes et tags, aucune perte.
- Notifications internes selon les réglages.

## Parcours navigateur (`npm run test:e2e`) — 20/20 réussis
Chromium (Playwright), fuseau Africa/Abidjan, sur le build de production. Journal : `docs/e2e-last-run.txt`.
- Ouverture sans compte, ajout rapide en rafale (focus conservé), tags.
- Fiche : deux étapes saisies vite sans perte, échéance « demain », tâche ouverte dans l'URL.
- Terminer avec message Annuler, persistance après rechargement.
- Liste personnalisée et ajout, Planifié groupé, recherche sans accents.
- 832×750 : navigation + liste, puis liste + fiche ; repli à 412 avec la fiche conservée.
- Thème Graphite en trois panneaux ; dialogues Suggestions et Arbitrage ; report appliqué.
- **Audit axe (WCAG 2 A/AA)** sans violation : fiche 412, Ma journée 412, fiche 832, Graphite 1280.
- Aucune erreur console.

## Défauts trouvés et corrigés pendant les tests
- Ajout rapide en rafale : le titre suivant pouvait être effacé. Corrigé : le champ est vidé immédiatement et restauré en cas d'erreur.
- Deux étapes ajoutées vite : la première était perdue. Corrigé avec des écritures atomiques ; même correction pour les tags.
- Dialogue d'arbitrage ouvert sans sélection (données arrivées après l'ouverture). Corrigé : tout est sélectionné par défaut.
- Tâches reportées encore affichées comme à faire aujourd'hui. Corrigé : elles passent dans la section « Reportées ».
- Contraste insuffisant des textes secondaires. Corrigé (passe axe).

## Captures (`docs/screenshots/`)
412×960 : `412-ma-journee`, `412-fiche`, `412-navigation`, `412-recherche` · 832×750 : `832-ma-journee`, `832-fiche` · 1280×800 : `1280-ivoire`, `1280-graphite`, `1280-suggestions`, `1280-arbitrage`.

## Non testé
- Fold7 physique, Samsung Internet, iOS Safari.
- Notifications système réelles (permission refusée par défaut dans le navigateur de test).
- Installation PWA et fonctionnement hors ligne sur un appareil réel.
