# B.I.KUGAN (ex-BYAKUGAN) — V3 « carnet numérique »

*Think. Act. Remember. Evolve.*

Application personnelle de tâches au comportement proche de Microsoft To Do (Ma journée, listes intelligentes, étapes, échéances, rappels, récurrences, notes), complétée par des objectifs SMART mesurables, une base de Savoirs (Humain, Monde, Finances) avec révisions espacées, un tracker d'habitudes, un planner horaire, des journaux à modèles, un vision board et des KPI personnels et un suivi des ressources (outils, comptes, abonnements en FCFA), dans une interface de carnet papier premium. Pensée d'abord pour le Samsung Galaxy Z Fold7 (plié et déplié), utilisable sur tout navigateur récent et installable (PWA, hors ligne).

- **Production** : https://byakugan-rho.vercel.app (déploiement Vercel depuis la branche `main`)
- **Version** : 3.9.3 · **version pilote** (menu contextuel de l'app : un appui long ou un clic droit ouvre le menu de l'élément pressé — tâche, liste, groupe, fiche — ou un menu général, à la place de celui du navigateur ; bouton « ⋯ » des listes toujours visible sur écran tactile, ce qui rend la suppression d'une liste accessible sur tous les téléphones). 3.9.2 (vérifications finales : React Router 7, 0 vulnérabilité dans les dépendances de l'application ; règles d'accès Supabase optimisées ; aucune adresse e-mail dans le dépôt). 3.9.1 (tableau de bord de la 3.8 conservé, sans bloc de synthèse ajouté ; « Taux de conversion » sur la page Ressources matérielles ; la carte Abonnements n'affiche un total converti que si toutes les devises ont un taux). 3.9.0 (séances hermétiques : la déconnexion retire les données du compte de l'appareil, un autre compte ne reprend jamais ces données ; retour sur Ma journée après connexion ; paramètres organisés en sections avec bouton rouge « Se déconnecter » en bas ; apparence Clair, Sombre ou Système puis couleurs d'accent ; sections Tâches, Mémoire et Mes listes réductibles ; Ressources en deux grandes entrées, financières et matérielles, avec récapitulatif ; synthèse des abonnements déplacée sur le tableau de bord ; RLS activé sur la table des clés de notification). 3.8.0 (ergonomie : panneau de fiche affiché seulement quand une tâche est ouverte ; Planning qui s'adapte à la largeur ; offre Pro mise en attente pendant une saisie ; tableau de bord en trois blocs ; recherche sans titre répété ; Tracker → Habitudes, Planner → Planning, Journal → Journaux ; lien « Tableau de bord » visible ; version et crédits dans À propos ; connexion : messages d'erreur clairs pour Google et les liens e-mail, renvoi de l'e-mail de confirmation). 3.7.6 (correctif : le nombre de tâches en retard était invisible dans le menu ; validateur de simulation : échéances à venir acceptées). 3.7.5 (Paramètres › Stockage › « Réinitialiser cet appareil » : sauvegarde téléchargée puis effacement local, double confirmation ; prompt et validateur du jeu de simulation du compte de test). 3.7.4 (correctif : vue Planner de Ma journée et barre d’outils des notes, cassées par des noms de styles en double). 3.7.3 (illustration plein écran sur l’accueil, derrière la carte en verre dépoli). 3.7.2 (l’application s’appelle désormais B.I.KUGAN : titre, application installée, rapport, offre Pro ; identifiants techniques inchangés pour préserver les données). 3.7.1 (nouveau logo B.I.KUGAN adapté à chaque thème, clair ou sombre, icônes d’application régénérées). 3.7.0 (accueil puis page de connexion dédiée, Google en premier ; paramètres refaits ; Coffre de documents ; pièces jointes des tâches et compléments des listes ; séries façon flamme ; mode lecture et annotations des journaux ; filtres Savoirs sur une ligne et recherche en loupe ; visuels des biens ; rapport PDF et JSON pour IA ; plein écran ; fenêtre d'administration). 3.6.1 (illustration de l'offre Pro, soleil animé du tableau de bord). 3.6.0 (ressources financières : bilan, patrimoine estimé, comptes et points hebdomadaires, débiteurs avec profils de risque, dépenses déduites ; offre Pro présentée sans paiement ; connexion, compte, accueil, cartes et courbes redessinés). 3.5.0 (lot C : compte e-mail et mot de passe ou Google, synchronisation facultative entre appareils, fusion champ par champ, conflits signalés, Profil exclu par défaut). 3.4.0 (courbes arrondies, lignes et fonds de page plus visibles, icône Profil, copyright « Propulsé par gooroo · Patrick Dali », audit de cohérence et d'optimisation). 3.3.0 (thème Écran clair blanc pur, couleurs secondaires douces ou vives et couleur d'accent au choix, en clair comme en sombre). 3.2.0 (navigation : section Mémoire en grille 3 × 3 Objectifs · Ressources · Dash / Savoirs · Tracker · Journal ; bouton Profil à la place de Historique pour les données perso ; Évolutions dans le Dash ; tâches terminées par semaine dans le Tracker). 3.1.0 (lot B : journaux à 7 modèles avec couvertures, favoris, blocs et autocollants ; vision board avec diaporama et export en fonds d'écran ; Ressources › Perso avec 6 KPI ; Historique › Évolutions). 3.0.0 (lot A : thèmes Papier beige et blanc, Savoirs avec catégories, familles et icônes, tracker d'habitudes, planner dans Ma journée, animations). Lot suivant : C (synchronisation Supabase). Avant : Phases 1 à 5 du cahier des charges : fondations, moteur de tâches, Ma journée, notes enrichies, ATLAS (connaissances) et révisions espacées, objectifs SMART (avec images de visualisation), ressources et abonnements. La 2.4 ajoute le tableau de bord (clic sur le logo), une navigation compacte et visuelle, des filtres allégés et des détails de carnet.
- **Données** : locales à l'appareil (IndexedDB `byakugan-v2`). Pas de compte, pas de synchronisation pour l'instant ; le volet sécurité (comptes Supabase) est prévu ensuite.

## Démarrer

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests unitaires du moteur (vitest)
npm run build      # vérification des types + build de production (dist/)
npm run test:e2e   # parcours navigateur + captures + audit axe (après build)
```

## Documentation

| Document | Contenu |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Architecture, schéma de données, règles du moteur |
| [docs/GUIDE.md](docs/GUIDE.md) | Guide d'utilisation (Fold7 plié / déplié) |
| [docs/FONCTIONNALITES.md](docs/FONCTIONNALITES.md) | Fonctionnalités disponibles, limites connues, phases restantes |
| [docs/EXPLOITATION.md](docs/EXPLOITATION.md) | Sauvegarde, restauration, reprise V1, déploiement, maintenance |
| [docs/RAPPORT-TESTS.md](docs/RAPPORT-TESTS.md) | Rapport de tests et captures |

## Première version (V1)

La V1 (v0.10.1) n'est ni supprimée ni modifiée : elle est conservée dans l'historique Git (commit `263a45b`, toujours présent dans l’historique de `main`) et dans le dépôt d'origine. Ses données éventuelles sur un appareil (bases `byakugan_*`) ne sont jamais modifiées ni supprimées. Depuis la 3.7, le menu « Reprise de la première version » est retiré des paramètres (à la demande) ; les bases V1 restent intactes sur les appareils concernés.

---

© 2026 BYAKUGAN — Version pilote. Propulsé par gooroo · Patrick Dali. Tous droits réservés.
