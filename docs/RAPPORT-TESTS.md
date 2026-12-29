# Rapport de tests — v3.13.2 (version pilote)

## v3.21.0

- Tests unitaires : 207/207. En navigateur : général 305/305, Projets 65/65, carte 28/28, habitudes 31/31 (vue réduite à 280, 360, 412 et 1280 px).
- Les parcours en navigateur demandent un build avec `VITE_SUPABASE_URL` (adresse du projet) et `VITE_SUPABASE_PUBLISHABLE_KEY` (valeur factice acceptée : le serveur est simulé).

## v3.20.0

- Tests unitaires : 205/205. En navigateur : général 305/305, Projets 65/65, carte 28/28, habitudes 15/15 (`npm run test:e2e:habitudes`, dont l'appui long tactile simulé).

## v3.19.0

- Tests unitaires : 201/201, dont la fusion des domaines entre deux appareils et la protection contre une ancienne version. En navigateur : parcours général 305 points, Projets 65/65, carte et domaines 28/28.

## v3.18.0

- Tests unitaires : 195/195. En navigateur (serveur simulé) : parcours général 305 points, Projets 65/65, carte des savoirs 16/16.
- 40 écrans parcourus à 280, 360 (sombre) et 1280 px : débordement, contraste (axe), taille des cibles, erreurs de console.
- Le parcours général attend désormais l'affichage des progressions avant de les compter (échec constaté quand les suites tournaient ensemble).

## v3.17.1

- Tests unitaires : 175/175. Tests en navigateur (serveur simulé) : 305/305.
- Processeur ralenti 6 fois, 300 tâches : tâche envoyée en 1,2 s ; pendant l'envoi bloqué d'une photo, 1,5 s ; après une réponse perdue, 4,4 s (avant : rien après 25 s).

## v3.17.0

- Tests unitaires : 173/173. Tests en navigateur (serveur simulé) : 304/304, dont inscription, désactivation, absence de doublon et relais local.
- Réception testée dans un Chromium complet : message affiché avec texte et boutons ; message illisible remplacé par un texte neutre.
- Serveur réel : tâche planifiée exécutée, calcul fait sur le compte de présentation, envoi tenté vers une adresse factice, puis inscription morte retirée. Accès refusés sans secret ni session.
- Reste à vérifier sur le téléphone : la réception réelle, application fermée.

## v3.16.0

- Tests unitaires : 170/170. Tests en navigateur (serveur simulé) : 299/299, dont la page Notifications à 288, 412 et 832 px et l'audit axe.
- Notifications de l'appareil : autorisation et affichage du système simulés ; l'affichage réel et ses boutons restent à vérifier sur le téléphone.

## v3.15.0

- Tests unitaires : 154/154. Tests en navigateur (serveur simulé) : 281/281. Contrastes vérifiés aussi sur Écran clair et Nuit lavande (10 pages chacun).
- Vitesse, processeur ralenti 4 fois, réseau simulé lent : première récupération de 24,5 s à environ 5 s (petit compte, environ 750 éléments) ; au-delà de 60 s à environ 7 s (environ 2 700 éléments). Changement de page : 0,1 à 0,6 s, contre 1,3 à 1,6 s pour Objectifs en quittant Habitudes.

## v3.14.0

- Tests unitaires : 152/152. Tests en navigateur (serveur simulé) : 279/279, contrastes (axe) compris sur le thème Lavande claire.
- Nouveaux : synchronisation des Grandes questions, des réglages et du Coffre (rien ne part sans accord), fichier en attente jamais pris pour une suppression, présentation montrée une seule fois.

## Tests de bout en bout : 268/268 réussis (3.13.2) · tests unitaires : 143/143

Le serveur Supabase est simulé : session de test, lecture vide, envois acceptés, temps réel factice. Aucun appel au vrai serveur.

### 3.13.2
- Fiche tâche à 288 px : un titre long s'affiche en entier.

### 3.13.1
- À 288 px de large : dix écrans sans débordement, pied du menu sans chevauchement, un seul lien actif.

### 3.13.0
- Nouvel objectif : 3 informations (titre, cible et unité, date limite) ; le plan SMART complet s'ouvre depuis ce formulaire.
- Mesure : le bouton « Mesure » ouvre la feuille, champ de valeur prêt à la saisie, commentaire replié.
- Objectif sans tâche : « aucune action pour l'instant ».

### 3.12.0
- Écran compact (412 px) : bouton rond « + » de 56 px ; la feuille d'ajout s'ouvre, garde le focus pour enchaîner et se ferme avec Échap.
- La carte d'accueil est dans la page et défile avec les tâches.
- Contraste du jour choisi dans le planning corrigé (texte blanc sur fond assombri, audit axe du planning 412 réussi).
- Tests ajustés : attente de l'écriture de l'état replié avant rechargement ; le dialogue Pro est désigné par son nom (la feuille d'ajout est aussi un dialogue).

### 3.11.1
- Déconnexion : retour direct à la connexion, sans dialogue ni téléchargement ; copie locale du compte retirée.

### 3.11.0
- Sans session, toute page renvoie à la connexion. Il n'y a plus de « Continuer sans compte ».
- Salutation avec le prénom du compte.
- Synchronisation automatique : les données partent au compte sans aucune action.
- Mot de passe sans chiffre refusé à la création ; erreur de connexion en français.
- Sécurité : double authentification proposée, changement de mot de passe, déconnexion de tous les appareils, prénom du profil.
- Suppression du compte : confirmation écrite obligatoire ; contrôles d'accessibilité (axe) réussis.
- Vérifié à part : écran d'effacement des anciennes données locales (bouton bloqué sans sauvegarde ni choix explicite ; anciennes bases supprimées).

### Contrôles faits sur la base de production (puis annulés)
- Le compte principal ne voit aucun objet du compte de test.
- Le compte de test voit ses 5 419 objets.
- Un envoi visant un identifiant du compte de test est refusé (statut `rejected`), sans erreur bloquante.

## Tests unitaires (`npm test`) — 143/143 réussis

### 3.11.0
- L'identifiant serveur dépend du compte.
- Un identifiant d'un autre compte est refusé sans bloquer la synchronisation, puis renvoyé sous l'identifiant du compte.
- Salutation : Bonjour avant 12 h, Bon après-midi à partir de 12 h, Bonsoir à partir de 18 h.

### 3.10.2 (6)
- Profils : nom de base par compte et pour l'invité ; l'ancienne base reliée à un compte reste à ce compte ; identifiant invalide traité comme invité.
- Les données d'un compte ne sont visibles ni par l'invité ni par un autre compte.
- Copie explicite des données invité vers un compte : rien n'est remplacé, l'invité garde sa copie.
- Salutation : prénom saisi, sinon prénom du compte, sinon « Bonjour ! ».

### 3.10.1 (2)
- Ma journée : tâches ajoutées et à échéance du jour, importantes en tête, tâche retirée exclue.
- Tags : couleur stable (insensible à la casse et au #), 3 couleurs.

### 3.10 (8)
- Récurrences : le 31 devient le dernier jour du mois sans dérive (31 janv. → 28 févr. → 31 mars) ; jours programmés (lun, mer, ven) ; date fixe : un paiement en retard ne décale pas la date suivante ; après réalisation : la suivante part du jour de clôture ; une seule occurrence ouverte, la manquée passe à l'historique (idempotent) et la vue Récurrentes n'a qu'une ligne par série ; « cette occurrence » : la suivante reprend le modèle et le calendrier de la série.
- Graphiques : début de période et nombre de barres (semaines, mois, « Tout »).
- Objectifs : un objectif sans cible ni critères complets est un brouillon à compléter, non suivi.

### 3.9 (3)
- Apparence : reprise des anciens réglages en Clair/Sombre/Système ; « Système » suit l'appareil avec les styles choisis.
- Déconnexion hermétique : toutes les données retirées (coffre compris), identifiant du compte oublié, apparence conservée, réglages du compte remis à zéro.

### 3.8 (3)
- Recherche : titre affiché une seule fois, extrait tiré du champ trouvé et emplacement indiqué.
- Connexion : messages clairs pour lien expiré, accès refusé par Google, échange de code impossible, e-mail non confirmé.

### 3.7 (6)
- Série globale : jours tenus d'affilée, jours libres sans perte, aujourd'hui en cours ne casse rien ; série en retard signalée.
- Coffre : création avec vignette, expiration à 60 jours, refus d'un code ; absent d'une sauvegarde par défaut, inclus sur demande, conservé lors d'une restauration sans coffre.
- Rapport : période, synthèse, JSON `byakugan-report/1`, Markdown, annotations reprises.
- Icône des biens déduite de la catégorie.

## Bout en bout (`npm run test:e2e`) — 246/246
- 3.10 : création de fiche (titre et idée principale d'abord, date et heure automatiques, « Plus de détails ») ; fiche : coche de l'étape en 3 niveaux, rattachement, bloc « exemple personnel », mode lecture plein écran ; journaux : filtres sur une ligne, filtre par type avec ×, « Tout effacer », lecture de toutes les pages en continu ; Savoirs : familles de filtres sur une seule ligne défilante, filtre actif en tête ; Évolutions : icônes période et vue sur chaque graphique, vue tableau sur 12 mois, choix retenus après rechargement, plus de zone vide géante ; Ressources : récapitulatif en une liste de 9 lignes ; récurrences : 3 modes, portée des modifications, jours programmés, une ligne par série dans Récurrentes.
- 3.9.3 : clic droit sur une tâche → menu de la tâche ; clic droit sur l'en-tête d'une liste → ses options ; champ de saisie → menu natif conservé ; suppression d'une liste depuis la navigation par le menu contextuel. Vérifié à part sur téléphone émulé (Galaxy S9+) : appui long tactile → menu de la tâche, sans ouvrir la tâche au relâchement.
- 3.9 : Clair, Sombre, Système (suit l'appareil) ; styles filtrés selon le mode ; Mémoire et Mes listes réductibles, état conservé ; Ressources en deux entrées et récapitulatif ; plus de synthèse dans la liste des abonnements, synthèse et taux sur le tableau de bord. La déconnexion réelle demande un compte Supabase : elle est couverte par les tests unitaires, pas par le parcours automatisé.
- 3.8 : offre Pro mise en attente pendant une saisie puis affichée ; tableau de bord en blocs (8 indicateurs, 2 repères d'argent, raccourcis) ; lien « Tableau de bord » ; À propos (version et crédits) hors de la barre latérale ; libellés Habitudes, Planning, Journaux.
- 3.7 : accueil puis connexion (Google en premier, « Continuer sans compte », une seule fois) ; tracker (case sur la ligne du titre, flamme 7 jours) ; journal (mode lecture, annotation surlignée, taille d'autocollant) ; coffre (ajout photo, grille, bouton flottant, alerte d'expiration) ; pièce jointe de tâche visible dans les médias de la liste (compléments 2 × 2) ; Savoirs (3 lignes, loupe repliable, autres filtres) ; rapport (synthèse, JSON pour IA, version imprimable) ; paramètres (compte en premier, notifications 3 × 2, reprise V1 retirée, plein écran) ; audits axe sur chaque écran nouveau.


### 3.6 — ressources financières (8)
- Un relevé par compte et par jour ; dernier solde connu à une date.
- Dépenses déduites entre deux points = début + revenus − fin, comparées au détail (le jour de départ n'est pas compté).
- Devises jamais additionnées ; conversion seulement avec un taux saisi.
- Profil de risque × retard → % et montant attendus ; synthèse par débiteur.
- Patrimoine estimé = comptes + possessions + créances attendues − dettes (remboursements déduits).
- Totaux mensuels pour le graphique.
- Refus des numéros complets, codes PIN et mots de passe (rien n'est enregistré).
- Sauvegarde et restauration incluent les finances ; tables financières soumises à un accord de synchronisation distinct du Profil.

### 3.1 — journaux, vision board, KPI perso, évolutions (8)
- 7 modèles ; page créée du modèle, deux modifications simultanées d'une check-list sans perte, insertion et déplacement de blocs, favoris ; autocollants, image de page, suppression en cascade, recherche sans accents.
- IMC, taux d'épargne refusé entre devises différentes, sommeil moyen sur 7 jours, 6 KPI ; saisie validée, unité imposée, correction, sauvegarde et restauration.
- Post-its et images masquées dans la sauvegarde ; restauration d'une sauvegarde antérieure à la 3.1.
- Tâches par semaine, tracker par semaine sans jours non programmés, prélèvements par mois et par devise.

### 3.0 — tracker et planner (6)
- Jour non programmé neutre ; mesure, série et taux ; série récurrente pointée, annulée, mesurée ; grille hebdomadaire ; sauvegarde des habitudes et pointages ; tâches du planner et horaire recopié sur l'occurrence suivante.

### 2.4 — vues regroupées (1)
- « En retard » : seules les tâches ouvertes dont l'échéance est passée, sans copie ; une tâche terminée en sort. « Récurrentes » : tâches avec répétition.

### Moteur de tâches (22 + 1)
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

### Phase 3 — ATLAS et révisions (15)
- **Test E (révisions)** : J0 = 1er janvier → 2, 4, 8, 15 et 31 janvier ; cycle complet Maîtrisé ; Partiel (essai le lendemain puis reprise) ; Oublié puis nouveau cycle ; retard (J+1 fait le 20 janvier → J+3 le 22, J+7 le 26) ; activation/désactivation ; limite de session ; historique ; une seule tâche « Réviser » par jour.
- **Test D (capitalisation)** : note avec pièce jointe → connaissance ; tâche terminée, mise à la corbeille puis purgée → pièces jointes supprimées, connaissance conservée et toujours trouvée par la recherche.
- Associations multiples tâches ↔ connaissances, filtres ATLAS.
- Sauvegarde aller-retour avec fichier binaire, encodage base64.
- Markdown : analyse, liens non sûrs refusés, cases à cocher, mise en forme par la barre d'outils, texte brut.

### Phase 4 — objectifs SMART (24)
- **Test C (liste et objectif)** : objectif SMART, deux listes associées (une créée, une existante), trois tâches ; terminer une tâche fait passer les actions à 1/3 sans toucher au résultat ; une mesure fait passer le résultat à 25 % sans toucher aux actions ; correction d'une mesure.
- Objectif à la baisse (90 → 80 kg), recul et dépassement conservés, barre bornée, écart à la cible ; initiale = cible ; valeurs manquantes.
- Exclusions : annulées, corbeille, occurrence récurrente future (incluse une fois sa date arrivée), terminées archivées conservées ; « non calculable » sans tâche.
- Une liste, un objectif ; associer/retirer sans copie de tâches ; réordonner ; duplication de liste non rattachée ; message de changement d'objectif lors d'un déplacement.
- Complétude SMART, brouillon, échéance dépassée non bloquante, pas de clôture automatique, clôture avec bilan, archivage/désarchivage, réouverture, suppression sans perte de tâches, modification des critères sans écraser l'état ni les listes.
- Recherche, suggestions de Ma journée, notifications, sauvegarde aller-retour et anciennes sauvegardes.
- Images de visualisation : première image en fond, cadrage borné, retrait du fond, suppression, refus d'un fichier non image, limite de 8 ; images conservées par la sauvegarde et supprimées avec l'objectif.

### Phase 5 — ressources et abonnements (13)
- **Test F** : une ressource liée à deux tâches, une seconde ressource sur l'une d'elles ; relations vérifiées dans les deux sens (index multi-valeurs) ; association idempotente ; retrait ; suppression de la ressource sans perte de tâches.
- Action créée depuis une ressource : vraie tâche, liste Tâches par défaut, liste choisie, Ma journée facultative, tags.
- Déplacement, duplication (ressources conservées) et purge d'une tâche (association retirée, ressource conservée) ; objectifs concernés directs et par liste ; suppression d'objectif ; archivage ; recherche (archives filtrées).
- Garde-fou : mot de passe, clés API (plusieurs formats), phrase de 12 mots, secret MFA refusés à la création, à la modification et dans l'offre ; textes ordinaires acceptés ; liens `javascript:` refusés.
- **Test G** : normalisation de chaque fréquence (mensuelle × 12, annuelle ÷ 12, trimestrielle, semestrielle, hebdomadaire, personnalisée, sans prix) ; synthèse avec actifs, résiliation programmée, essai, suspendu, résilié, expiré, archivé ; FCFA et USD jamais additionnés sans taux, total converti avec le taux le plus récent ; répartition par catégorie.
- Renouvellements : prochaines dates et fin d'essai, notifications (date de rappel, 7 jours, désactivables), confirmation qui avance la date, décale le rappel et historise le prélèvement, passage de l'essai en actif, rattrapage de périodes manquées, fin de mois.
- Tâche de renouvellement liée sans doublon ; décision « Résilier » sans effet automatique ; note hors 1–5 refusée ; confirmation qui termine la tâche.
- Catégories (renommage propagé, retrait sans suppression), taux datés ; sauvegarde aller-retour et anciennes sauvegardes sans ressources.

## Parcours navigateur (`npm run test:e2e`) — 165/165 réussis

- 3.6 : carte d'accueil ; finances depuis Ressources ; numéro de carte refusé ; point hebdomadaire et dépenses déduites (60 000 → 50 000 = 10 000) ; débiteur au profil D → 30 % attendus ; dépense détaillée ; offre Pro (9 900 / 1 200 FCFA, −31 %, aucun paiement) ; ouverture automatique après 2 minutes (horloge simulée), une seule fois par appareil ; audits axe finances, débiteurs, premium. Bout en bout : 180/180.
- 3.5 : aucune requête vers Supabase sans connexion pendant tout le parcours ; formulaire de compte (erreur traduite sur réponse serveur simulée, Google, mot de passe ≥ 8), audit axe. Tests unitaires de synchronisation (11) sur deux appareils simulés et un serveur reproduisant `byk_push`/`byk_pull` : création et modification croisées, fusion de champs, conflit signalé puis « Prendre l'autre version », suppressions (propagée, copie gardée, remise en place), Profil jamais envoyé sans accord, réglages partagés seulement, pièces jointes, changement de compte, idempotence. **Non testé ici** : la connexion réelle (création de compte, e-mail de confirmation, Google), qui demande un compte et la configuration du fournisseur Google.

- 3.4 : copyright présent, courbes et mini-courbes en Bézier, Profil (axe), deux réglages successifs conservés, thèmes papier en couleurs douces. Tests unitaires : 92 (dont 3 pour l'arrondi monotone des courbes). Audit : aucune icône manquante dans le sprite, aucune classe CSS orpheline ; script principal 60 Ko gzip + bibliothèques 88 Ko gzip (en cache).

- 3.3 : Écran clair (fond blanc, texture désactivée, couleurs vives par défaut), accent Bleu appliqué, Douces/Vives, accent éclairci en mode sombre ; audits axe : réglages, Ma journée, Tracker et Dash en Écran clair, Graphite en couleurs vives.

- 3.2 : grille Mémoire (6 tuiles dans l'ordre), Profil à la place de Historique, plus d'onglet Perso dans Ressources, Dash › Évolutions (`/tableau-de-bord/evolutions`), bouton Historique du Dash, redirection de `/historique/evolutions`, graphique des tâches terminées par semaine dans le Tracker.
Chromium (Playwright), fuseau Africa/Abidjan, sur le build de production. Journal : `docs/e2e-last-run.txt`.
- Image de visualisation chargée par le sélecteur de fichiers : fond fondu de l'en-tête, image réduite en JPEG avant stockage, marquée « En fond », cadrage appliqué, axe sans violation (captures `1280-objectif-image`, `1280-objectif-galerie`, `412-objectifs`).
- Ouverture sans compte, ajout rapide en rafale (focus conservé), tags.
- Fiche : deux étapes saisies vite sans perte, échéance « demain », tâche ouverte dans l'URL.
- Terminer avec message Annuler, persistance après rechargement.
- Liste personnalisée et ajout, Planifié groupé, recherche sans accents.
- 832×750 : navigation + liste, puis liste + fiche ; repli à 412 avec la fiche conservée.
- Thème Graphite en trois panneaux ; dialogues Suggestions et Arbitrage ; report appliqué.
- **Audit axe (WCAG 2 A/AA)** sans violation : fiche 412, Ma journée 412, fiche 832, Graphite 1280.
- Phase 3 : note enrichie (titre, texte, case à cocher, image jointe), aperçu et case cochée ; transformation en connaissance (domaine VALUE, catégorie, question, réponse, J0 = hier) ; badge sur la note ; liste ATLAS « J+1 · aujourd'hui » ; fiche avec frise de 5 étapes ; session de révision en 412 (réponse masquée avant « Afficher la réponse », Maîtrisé → J+3) ; recherche « epargne » trouvant la connaissance.
- Audit axe supplémentaire : éditeur de note, ATLAS, fiche ATLAS, session de révision.
- 3.1 lot B : 7 modèles avec couvertures, journal créé, page remplie (humeur, étoiles, cases, texte) et retrouvée après rechargement, autocollants collés et déplacés à la souris, 5 journaux avec favori en tête, onglet Favoris, recherche globale « idees claires » ; vision board (image d'objectif + 2 post-its), diaporama plein écran, export PNG 1080 × 2520 téléchargé, carrousel animé dans Objectifs ; 9 valeurs perso saisies, IMC 25,5, taux d'épargne 30 %, sommeil moyen 7 h, courbe et valeurs du poids ; Évolutions avec au moins 6 graphiques. Audit axe sur chaque écran, 1280 et 412.
- 3.0 lot A : trois habitudes créées (dont « certains jours » et « mesure en % »), pointage, mesure 50 %, jours non programmés neutres sans aucun « manqué », horaire 09:30 + 1 h placé dans le planner, tâches sans horaire listées, thèmes Papier blanc et beige, redirections /atlas et /connaissances vers /savoirs, icônes et familles des Savoirs. Audit axe : tracker 1280 et 412, planner, deux thèmes clairs.
- Phase 4 (Test C dans le navigateur) : assistant SMART complet, objectif actif, « non calculable » sans tâche, deux listes associées, 0/3 puis 1/3 tâches avec résultat inchangé, mesure à 25 % avec actions inchangées, graphique et tableau des mesures, objectif affiché dans la fiche tâche, catalogue à deux barres en 412, bilan pré-rempli, clôture sans perte de listes, recherche « precaution ». Audit axe : assistant, fiche objectif, catalogue 412, bilan 412.
- Phase 5 (Tests F et G dans le navigateur) : mot de passe saisi dans le commentaire signalé et création refusée ; ressource créée ; deux actions créées depuis la fiche ; seconde ressource (abonnement mensuel) créée depuis la fiche d'une tâche ; relations dans les deux sens ; abonnement annuel en USD ; synthèse « 12 000 FCFA + 10,00 $US » sans addition, puis total converti de 18 000 FCFA par mois avec un taux saisi ; notification de renouvellement à 3 jours ; tâche de renouvellement sans doublon ; confirmation (prélèvement historisé, tâche terminée) ; évaluation 4/5 « Conserver » ; suppression de la ressource avec tâches conservées ; recherche. Audit axe : formulaire, taux, confirmation, catalogue 1280 et 412, fiche.
- 2.4 : clic sur le logo → tableau de bord ; 8 indicateurs ; graphique des 14 jours avec info-bulle au survol ; indicateur « En retard » cliquable → vue En retard ; vue Récurrentes depuis la navigation ; 4 espaces en boutons ronds ; pastilles de filtre ≤ 34 px. Audit axe : tableau de bord 1280 et 412, navigation 412.
- Aucune erreur console.

## Défauts trouvés et corrigés pendant les tests
- Ajout rapide en rafale : le titre suivant pouvait être effacé. Corrigé : le champ est vidé immédiatement et restauré en cas d'erreur.
- Deux étapes ajoutées vite : la première était perdue. Corrigé avec des écritures atomiques ; même correction pour les tags.
- Dialogue d'arbitrage ouvert sans sélection (données arrivées après l'ouverture). Corrigé : tout est sélectionné par défaut.
- Tâches reportées encore affichées comme à faire aujourd'hui. Corrigé : elles passent dans la section « Reportées ».
- Contraste insuffisant des textes secondaires. Corrigé (passe axe).
- **Phase 3 — texte perdu pendant une longue saisie dans une note** : les dialogues replaçaient le focus sur leur premier champ à chaque mise à jour de l'écran (défaut présent depuis la v2.0.0, touchant tous les dialogues). Corrigé. De plus, après un bouton de mise en forme, le curseur est placé en fin de zone au lieu de sélectionner la ligne, et les champs ne sont jamais resynchronisés depuis la base pendant la saisie.
- Contraste du bouton d'accent et du bouton « Partiellement maîtrisé ». Corrigé.
- **Phase 5** : message d'erreur du formulaire qui restait affiché après correction ; date de renouvellement répétée deux fois dans la fiche ; libellés de la synthèse coupés en 412. Corrigés.
- **2.4** : tuiles de navigation qui débordaient sous la couture (colonnes de grille sans `minmax(0, 1fr)`), libellés tronqués (navigation élargie à 296 px, compteurs d'espaces passés en info-bulle), libellé « Abonnements / mois » coupé en 412. Deux vérifications instables du parcours stabilisées (attente de l'animation du dialogue avant l'audit axe, délai de traitement d'image porté à 15 s). Corrigés.
- **Phase 4** : graphique des mesures jamais redimensionné (affiché d'abord vide) et points empilés quand les mesures tombent le même jour ; titre de l'objectif tronqué dans l'en-tête ; modification des critères pouvant écraser l'état ou l'ordre des listes changés entre-temps. Corrigés.

## Captures (`docs/screenshots/`)
412×960 : `412-ma-journee`, `412-fiche`, `412-navigation`, `412-recherche` · 832×750 : `832-ma-journee`, `832-fiche` · 1280×800 : `1280-ivoire`, `1280-graphite`, `1280-suggestions`, `1280-arbitrage`.
Phase 5 : `1280-ressource-creation`, `1280-ressources`, `1280-ressource`, `412-ressources`, `412-ressource`.
2.4 : `1280-tableau-de-bord`, `1280-navigation`, `412-tableau-de-bord`, `412-tableau-de-bord-graphiques`, `412-navigation`.
Phase 4 : `1280-objectif-creation`, `1280-objectif`, `1280-objectif-mesures`, `412-objectifs`, `412-objectif`.
Phase 3 : `1280-note-enrichie`, `1280-transformer`, `1280-atlas`, `1280-fiche-atlas`, `412-revision-question`, `412-revision-reponse`, `412-atlas`.

## Non testé
- Fold7 physique, Samsung Internet, iOS Safari.
- Notifications système réelles (permission refusée par défaut dans le navigateur de test).
- Installation PWA et fonctionnement hors ligne sur un appareil réel.
