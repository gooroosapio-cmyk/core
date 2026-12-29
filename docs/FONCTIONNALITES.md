# Fonctionnalités, limites et suite

## v3.21.0 — Habitudes : vue réduite, groupes, favoris (29 décembre 2026)

- **Réduire / Étendre** : une ligne par habitude avec sa case du jour, ou les cartes avec le suivi des cases.
- **Grouper / Dégrouper** : avec ou sans titres de groupe.
- **Trier** : « Favoris » (favoris, du jour, libres aujourd'hui) ou « Couleur » (favoris, puis une couleur après l'autre). Dans chaque groupe, les habitudes sont rangées par couleur. Pointer ne change pas l'ordre.
- **Favoris** : appui long (ou « ⋯ ») › Ajouter aux favoris. Pour une tâche répétée, le favori est l'étoile « importante » de la tâche : elle passe aussi en tête de Ma journée et dans « Important ».
- L'affichage choisi est retenu sur l'appareil ; les favoris suivent le compte.

## v3.20.0 — Modifier une habitude (29 décembre 2026)

- **Appui long (ou « ⋯ ») sur une habitude › Modifier l'habitude…** : nom, icône, couleur, pointage (oui/non ou %), jours où agir. Fonctionne aussi pour une habitude née d'une tâche répétée.
- **Habitude née d'une tâche** : la tâche ouverte et les suivantes prennent les réglages (le nom de la tâche change aussi) ; les pointages passés sont gardés.
- **Rythme** : un rythme plus riche (mensuel, après réalisation…) reste « Rythme actuel » tant qu'on n'en choisit pas un autre. Un nouveau rythme relit aussi les anciens jours sans pointage.
- La carte affiche le vrai rythme de la tâche au lieu de « Tâche récurrente ».

## v3.19.0 — Domaines et sous-domaines à toi (29 décembre 2026)

- **Savoirs › Domaines** : créer un domaine et ses sous-domaines, renommer, choisir une couleur, retirer. Aussi depuis une fiche (« Nouveau domaine… »).
- **Partout** : liste, filtres, fiche, lecture, grandes questions, carte, savoirs d'une tâche, export CSV. « Catégorie » s'appelle désormais « Sous-domaine » dans les Savoirs.
- **Rien ne se perd** : retirer un domaine place ses fiches dans « À classer » ; retirer un sous-domaine les laisse dans le domaine. Doublons refusés (casse et accents ignorés). Humain, Monde et Finances se renomment mais ne se retirent pas.
- **Synchronisation** : domaines enregistrés avec les réglages, réunis un par un entre appareils. Une ancienne version de l'application ne peut pas les effacer durablement.
- **Limites** : deux niveaux ; si un même domaine est modifié hors ligne sur deux appareils, le dernier appareil synchronisé l'emporte pour ce domaine.

## v3.18.0 — Projets, carte des savoirs, audit (29 décembre 2026)

- **Projets** remplace le Coffre dans le menu Mémoire (le Coffre s'ouvre depuis Ressources, documents conservés). Quatre affichages : cartes, colonnes, tableau, frise. Fiche 360 : tâches, ressources, budget, personnes, domaines, liens. Revue de la semaine, projet par projet.
- **Relié au reste, rien n'est copié** : ressources, dépenses, objectif, savoirs, journaux, habitudes et documents du Coffre sont choisis là où ils existent. Coût d'un abonnement partagé réparti à parts égales, modifiable. Une ligne par devise, jamais additionnées.
- **Listes existantes** : proposées une par une, avec validation ; les tâches sont gardées. Supprimer un projet demande quoi faire de ses tâches et ne supprime aucun élément relié.
- **Carte des savoirs** : arbre Savoirs → domaine → catégorie → fiche, ou par grande question. Branches repliables, zoom, taille ajustée à l'écran. Point plein : maîtrisée ; anneau : à réviser. Au-delà de 40 fiches, les catégories arrivent repliées.
- **Audit d'ergonomie** : 40 écrans passés à 280, 360 (sombre) et 1280 px. Cibles de 48 px au doigt (onglets, filtres, liens de retour, petits boutons), contrastes relevés, deux débordements à 280 px corrigés, icône de « Commencer » et menu « … » de nouveau visibles.
- **Limites** : sous 340 px, la carte se fait défiler de côté ; l'étoile et le menu d'une tâche y font 32 à 36 px de large (48 px de haut).

## v3.17.1 — Envois qui ne se bloquent plus (29 décembre 2026)

- **Réponse perdue** (veille, changement de réseau) : la synchronisation attendait sans limite et tout ce qui suivait restait sur l'appareil. Délai de 30 s par requête, reprise immédiate au retour dans l'application ou du réseau, nouvel essai automatique.
- **Photos et documents** transférés à part : un gros fichier ne retient plus les tâches, notes et objectifs.
- **Envoi plus rapide** : 1 s après une modification (2,5 s avant), et tout de suite en quittant l'application.

## v3.17.0 — Notifications application fermée et nouvelle icône (29 décembre 2026)

- **Envoi par le serveur** : rappels, échéances du jour, révisions et arbitrage arrivent même quand B.I.KUGAN est fermée. À activer une fois par appareil (Paramètres › Notifications). Mêmes textes, mêmes heures calmes, mêmes « vu » et « plus tard » que dans l'application, car c'est le même calcul.
- **Pas de doublon** : quand l'appareil est inscrit, l'application ouverte laisse le serveur envoyer ; hors ligne ou si l'inscription échoue, elle prend le relais.
- **Arrêt** : désactiver ou se déconnecter retire l'inscription de l'appareil ; « Se déconnecter partout » retire celles de tous les appareils.
- **Limites** : l'appareil doit avoir du réseau ; une modification faite hors ligne n'est connue du serveur qu'à la synchronisation ; objectifs et abonnements restent dans le centre de notifications ; sur iPhone, l'application doit être ajoutée à l'écran d'accueil.
- **Icône** : nouvel œil irisé (écran d'accueil, onglet, notifications), version pleine pour les icônes rondes d'Android, pastille blanche pour la barre d'état.

## v3.16.0 — Notifications refondues (29 décembre 2026)

- **Une carte par chose à faire** : retard, échéance et rappel d'une même tâche sont réunis, avec une phrase claire (« En retard de 16 jours · prévue le 13 déc. »).
- **Page** : résumé, puis En retard, Aujourd'hui, Bientôt et « Déjà vu » (repliée). Action principale sur la carte, reports et autres actions dans « … ». Glisser à droite : vu ; à gauche : plus tard (demain 8 h). « Annuler » à chaque fois.
- **« Vu » tient** : une notification vue ne revient que si l'échéance ou le rappel change, à l'heure du rappel, ou à un nouveau palier d'objectif ou d'abonnement (`notifState`, synchronisé clé par clé). Les anciens identifiants lus sont repris.
- **Cloche** : compte les cartes affichées dans En retard et Aujourd'hui ; rouge s'il y a un retard. Appui long en écran compact : aperçu.
- **Appareil** (application ouverte) : rappels, échéances du jour et révisions le matin (un seul résumé au-delà de trois échéances), arbitrage ; boutons « Terminer », « Plus tard », « Réviser » ; heures calmes.
- **Paramètres** : exemple sous chaque type, heure du matin, heures calmes, « Bientôt » à 3 ou 7 jours, notification d'essai.

## v3.15.0 — Couleur, lecture directe et vitesse (30 décembre 2026)

- **Thèmes** Écran clair, Lavande claire et Nuit lavande : chaque page prend la couleur de sa tuile dans la navigation ; tuiles, icônes et domaines des Savoirs plus colorés.
- **Savoirs** : un œil au bout de chaque fiche ouvre la lecture directe ; fermer ramène à la liste.
- **Vitesse** :
  - données du compte lues par pages de 500 en une seule transaction (`applyBatch`) ; auparavant une transaction par ligne, qui bloquait les enregistrements ;
  - seuls les éléments modifiés sont comparés et envoyés (`only`), avec une comparaison complète au démarrage, après un échec et toutes les 15 minutes ;
  - lectures partagées et gardées en mémoire (`src/data/live.ts`) : les données s'affichent dès l'ouverture d'une page ;
  - pages préchargées quand l'appareil est libre ; cartes hors écran non dessinées ; animation unique pour l'historique des habitudes ;
  - « Enregistrement… » n'apparaît que si l'écriture dépasse 0,25 s.

## v3.14.0 — Lavande claire, horizons et Grandes questions (30 décembre 2026)

- **Thèmes** « Lavande claire » (par défaut pour les nouveaux comptes) et « Nuit lavande », accent « Ardoise ». Le thème déjà choisi n'est pas changé.
- **Objectifs par horizon** : court (92 jours ou moins), moyen (jusqu'à 366 jours), long ; calculé d'après l'échéance ou choisi dans la fiche. Onglets Tous / Court / Moyen / Long.
- **Grandes questions** (Savoirs) : regroupent des fiches de plusieurs domaines, dans l'ordre voulu, avec une séance de révision dédiée.
- **Tout dans le compte (Supabase)** : les Grandes questions, l'apparence, les réglages d'affichage et les notifications lues sont synchronisés. Le Coffre l'est aussi après accord (bouton dans le Coffre ou Paramètres). Restent propres à l'appareil : l'autorisation de notifier et le plein écran, qui dépendent du navigateur. L'appareil garde une copie de travail pour le hors ligne, retirée à la déconnexion.
- **Fichiers** : jusqu'à 20 Mo acceptés par le serveur (10 Mo avant) ; un fichier supprimé quitte aussi le stockage.
- **Présentation** : carrousel de 5 étapes, montré une fois par compte, relançable depuis Paramètres › À propos.
- **Serveur** : migrations `v314_questions_type` et `v314_vault_types_and_file_limit`.

## v3.13.2 — Fiche tâche (30 décembre 2026)

- Le titre et les étapes longues s'affichent en entier : le champ grandit avec le texte.
- Boutons de choix (répétition, habitudes, type de ressource…) : forme rétablie, déformée depuis la 3.13.0.
- Ligne « Horaire » : la durée n'est plus collée au trait.

## v3.13.1 — Écrans très étroits (29 décembre 2026)

Téléphone plié avec un affichage agrandi : la page ne dispose que d'environ 288 px (testé auparavant jusqu'à 340 px seulement).

- **Menu** : pied sur 3 colonnes et 2 lignes sous 360 px, sans chevauchement ; « Paramètres » et « À propos » ne sont plus actifs ensemble ; « Mes listes » sur une ligne.
- **Tableau de bord** : onglets sur une ligne avec l'historique en icône, chiffres en police de lecture, pastilles toujours rondes.
- **Savoirs** : bouton « Filtres » toujours visible (il sortait de l'écran en 3.13.0, même à 412 px).
- **Tâches et Habitudes** : titres plus larges, sur 2 lignes au plus.
- **Mises à jour** : recherchées à chaque retour dans l'application, puis appliquées quand elle passe en arrière-plan (jamais pendant une saisie).

## v3.13.0 — Savoirs et Objectifs allégés (29 décembre 2026)

D'après la 2ᵉ partie de l'audit (« Savoirs et Objectifs »).

- **En-tête des fiches réparé** (savoir, objectif, ressource) : retour de 48 px, titre sur toute la largeur restante, menu « ··· », infos sur une ligne dessous. Sur l'écran fermé, Modifier et Lecture de la fiche savoir passent dans « ··· ».
- **Fiche savoir** :
  - Domaine, Catégorie et Date d'apprentissage en lignes de 52 px, libellé à gauche et valeur à droite ; Maîtrise en boutons segmentés ;
  - en modification, seules les rubriques remplies s'affichent, avec « + Ajouter une rubrique » (une fiche vide commence par la définition) ;
  - « Réviser maintenant » reste en bas de l'écran quand une révision est due ;
  - « + Ajouter un bloc » remplace le paragraphe d'aide.
- **Liste des savoirs** : sur l'écran fermé, 3 pastilles rapides (À réviser, En cours, Tous) et un bouton « Filtres · N » qui ouvre une feuille avec toutes les familles. Pastille de retard courte : « En retard · 14 déc. ».
- **Nouvel objectif en 3 informations** : titre, cible chiffrée avec unité, date limite. Départ à 0 et début aujourd'hui. Le plan SMART complet reste à un toucher (« Plan SMART complet »). Sur l'écran fermé, l'assistant affiche « Étape 2 sur 5 · Mesurable » et une barre fine.
- **Mesure en un geste** : bouton « + Mesure » qui ouvre une feuille, clavier numérique prêt, date du jour, commentaire replié.
- **Fiche objectif** : chiffres en police de lecture (valeur actuelle en 28 px gras) ; avertissement de date dépassée en une ligne avec « Ajuster » ; progression en recul écrite « 75 / 85 kg · − 2 depuis le départ » ; « aucune action pour l'instant » au lieu de « non calculable… ».
- **Mes objectifs** : la photo devient une vignette de 48 px à gauche du titre (plus jamais derrière les chiffres) ; seuls les onglets d'état non vides s'affichent ; espace laissé sous la dernière carte pour le bouton « + ».
- **Aides retirées ou raccourcies** : progressions indépendantes, listes associées, critères SMART, images de l'objectif.
- **Pas encore fait** : barre de navigation en bas (Ma journée, Tâches, Savoirs, Objectifs, Plus).

## v3.12.0 — écran fermé du Fold lisible (29 décembre 2026)

D'après l'audit « rendre l'interface lisible sur l'écran fermé du Fold ». Règles chiffrées dans `docs/DESIGN.md`.

- **Hauteur rendue au contenu** (écran compact, moins de 600 px) :
  - la barre du haut (56 px) et l'en-tête se replient quand on fait défiler vers le bas, et reviennent en remontant ;
  - la carte « Bonjour » fait une ligne (64 px) et défile avec les tâches au lieu de rester collée ;
  - l'icône plein écran passe dans le menu (« Plein écran » en bas du tiroir) ;
  - le coin de page corné ne recouvre plus les boutons.
- **Texte** : titres d'écran en 22 px dans la police de lecture (le manuscrit est réservé au logo et au « Bonjour »), titres de tâche 16 px sur 2 lignes au plus, infos 14 px, pastilles 12 px sur une ligne coupées par « … ». Plus de titres de section en capitales.
- **Lignes** : la tâche garde toute la largeur pour son titre ; les habitudes passent sur deux étages (nom et case à cocher, puis « Série 0 · 6 % (30 j) »).
- **Ajout** : bouton rond « + » de 56 px en bas à droite. Dans Ma journée et les listes, il ouvre une feuille d'ajout rapide (titre seul). Ailleurs (habitude, ressource, journal, objectif, connaissance), il remplace la grande barre « Nouvelle … ».
- **Aides raccourcies** : notifications (aide derrière « i »), suggestions, ressource, page de journal, habitudes. Une tâche en retard avec rappel n'apparaît plus qu'une fois dans les notifications, avec ses deux motifs.
- **Bouton principal désactivé** : gris lisible au lieu de saumon pâle sous un texte blanc.
- **Écran large** : rien ne change, sauf les titres de section sans capitales.

## v3.11.1 — déconnexion directe, compte de présentation (12 décembre 2026)

- **Déconnexion** : un appui ramène à l'écran de connexion, sans dialogue ni téléchargement. Les dernières modifications sont envoyées au compte (10 s au plus). Si le réseau manque, la copie locale du compte est gardée fermée, invisible des autres comptes, et part à la prochaine connexion de ce même compte.
- **Passage à la 3.11** : les anciennes copies locales sont retirées sans écran ni question. Les données des comptes restent sur le serveur.
- **Plus de téléchargement imposé** :
  - la restauration n'exporte plus l'état actuel ;
  - la sauvegarde avec le coffre n'affiche plus de question ;
  - la suppression du compte ne propose plus de téléchargement.
  Les exports restent disponibles à la demande (JSON, CSV, rapport).
- **Compte de présentation (GoorooSapio)** : ses données de démonstration sur 6 mois restent sur le serveur et se synchronisent directement avec Supabase. Il ne peut pas être supprimé depuis l'application, et le serveur refuse aussi la suppression.
- **Captures d'écran** : l'application ne bloque pas les captures d'écran, et l'APK ne les bloquera pas non plus.

## v3.11.0 — application à compte, sécurité et confidentialité (12 décembre 2026)

- **Connexion obligatoire** (e-mail et mot de passe, ou Google) comme une application Android : sans session, toute page renvoie à la connexion. Plus de « Continuer sans compte ».
- **Données dans le compte** : tout est enregistré sur le serveur (Supabase) et synchronisé automatiquement, sans réglage. L'appareil ne garde qu'une copie de travail du compte connecté, retirée à la déconnexion. Chaque compte ne voit que ses données (règles d'accès du serveur).
- **Passage à la 3.11** : une fois par appareil, les anciennes données locales (mode sans compte, données de test, copies d'un autre compte) sont effacées. Un avertissement explicite s'affiche d'abord, avec le téléchargement d'une sauvegarde.
- **Correctif** : l'erreur « duplicate key value violates unique constraint objects_pkey » ne bloque plus la synchronisation. Les identifiants serveur dépendent désormais du compte. Un identifiant appartenant à un autre compte est refusé proprement, puis renvoyé sous l'identifiant du compte.
- **Paramètres › Sécurité** :
  - prénom du profil (salutation) ;
  - double authentification par application (QR code), exigée aussi par le serveur pour accéder aux données ;
  - changement de mot de passe (8 caractères, lettres et chiffres) ;
  - déconnexion de tous les appareils.
- **Paramètres › Confidentialité** : ce qui est stocké et où, choix pour la santé et les finances, téléchargement de toutes les données (JSON ; CSV et rapport dans Données), suppression définitive du compte (confirmation écrite).
- **Offre** : lue dans le profil serveur, que seul l'administrateur peut modifier. Les comptes Pro ne voient plus la proposition Pro.
- **Salutation** : « Bonjour, Prénom ! » avant 12 h, « Bon après-midi » de 12 h à 18 h, « Bonsoir » ensuite.

## v3.10.2 — profils hermétiques, salutation avec le prénom (12 décembre 2026)

- **Une base locale par profil** : chaque compte a sa propre base sur l'appareil, le mode invité aussi. Les données d'un compte (par exemple le compte de test) n'apparaissent plus en invité ni dans un autre compte.
- **Ancienne base conservée, intacte** : elle reste au compte auquel elle était reliée (sinon au mode invité). Rien n'est copié, fusionné ni effacé automatiquement. Le message « Synchronisation suspendue » ne devrait plus apparaître.
- **Connexion** : l'application rouvre la base du compte. Si elle est vierge et que le compte a des données, « Retrouver mes données » est proposé.
- **Déconnexion** : dernier envoi, puis la base du compte est retirée de l'appareil. Le mode invité n'est pas touché.
- **Données du mode invité** : Paramètres › Compte propose de les copier dans le compte, uniquement sur demande et avec confirmation. Rien n'est remplacé, et ni le Coffre ni les réglages ne sont copiés.
- **Salutation** : « Bon après-midi, Prénom ! » dans Ma journée et sur le tableau de bord. Le prénom vient du champ « Prénom » des Paramètres, sinon du compte Google.

## v3.10.1 — Ma journée complète, tags colorés (12 décembre 2026)

- Ma journée : plus de liste limitée aux tâches ajoutées à la main. Toutes les tâches ouvertes à échéance aujourd'hui y figurent d'office (sauf celles retirées de la journée), avec celles ajoutées ; les importantes passent en tête. Les tâches en retard sont regroupées dans une section repliée « En retard ». Le compteur de la navigation suit la même règle.
- Tags : trois couleurs douces (bleu, vert, violet), jamais de rouge pour ne pas se confondre avec les retards ; un même tag (ex. #finance) garde toujours la même couleur.
- Navigation : Profil, Corbeille, Paramètres et À propos restent toujours en bas, même quand Mémoire ou Mes listes sont repliées.
- Récapitulatif des ressources sur téléphone : la valeur passe sous le libellé, plus de chevauchement. Fiche de savoir : le titre garde la largeur, les boutons passent dessous sur écran étroit.

## v3.10.0 — lecture, filtres, graphiques, Savoirs, récurrences (12 décembre 2026)

- Journaux : icône « Lire » à côté de l'étoile (et sur chaque journal de l'étagère) : toutes les pages du journal défilent en continu dans un lecteur plein écran, de la plus ancienne à la plus récente, avec à chaque nouvelle page son numéro, sa date, l'humeur, le nombre de mots et d'annotations. Reprise à la dernière page lue, flèches page précédente / suivante, Échap pour fermer. Annotations visibles et possibles dans le lecteur.
- Filtres : toutes les familles de filtres tiennent sur une seule ligne qui défile (Savoirs, Journaux…) ; les filtres actifs passent en tête avec une ×, puis « Tout effacer » et le nombre de résultats. Journaux filtrables par type (les 7 modèles).
- Graphiques (Évolutions, Habitudes) : deux petites icônes par graphique, période (7 j · 30 j · 3 m · 6 m · 12 m · Tout) et vue (courbe · barres · tableau), retenues pour chaque graphique sur l'appareil. Le réglage global de période disparaît.
- Savoirs : création rapide (titre, idée principale, date et heure automatiques, « Plus de détails » repliable, rattachement possible à une tâche, une liste, un objectif, une ressource ou un journal). Sous l'essentiel de la fiche, un espace « Approfondir » de blocs : texte, intertitre, citation, liste, image, pièce jointe, exemple personnel, question de rappel, tableau, formule, code. Mode lecture plein écran annotable, avec « Fiche suivante » dans le filtre courant. Cycle de révision coché directement sur la fiche en 3 niveaux : À revoir · Moyen · Maîtrisé.
- Ressources : récapitulatif en une seule liste, chaque ligne avec icône colorée, valeur, pastille d'état (à jour, à surveiller, à traiter) et lien vers le détail.
- Appareil non relié : bandeau « Retrouver mes données » et parcours guidé en 3 étapes avec l'aperçu du contenu du compte (nombres seulement). Si l'appareil est vide, la liaison récupère les données ; sinon, choix explicite de la fusion. Profil et finances restent exclus sauf choix contraire.
- Récurrences : 3 modes — date fixe (un retard ne décale jamais la date suivante), après réalisation (la suivante part du jour où l'on termine), jours programmés (ex. lun, mer, ven). Le 31 devient le dernier jour du mois, sans dérive (31 janv. → 28 févr. → 31 mars). Une seule occurrence ouverte par série : quand la date suivante arrive, l'occurrence non faite passe à l'historique comme « manquée », sans rouge. La vue Récurrentes montre une ligne par série ; la fiche propose « Celle-ci et les suivantes » ou « Cette occurrence » et l'historique de la série.
- Audit : une tâche annulée n'est jamais « en retard » et les annulées sont rangées dans un historique replié (« N actives ») ; en-tête de liste compact sur écran plié ; Évolutions ne s'affiche plus vide (tableau caché qui étirait la page) ; « Total converti » seulement si toutes les devises ont un taux, sinon montant exclu signalé et lien pour compléter le taux ; graphique des objectifs à graduations entières et une seule étiquette de cible ; objectif sans cible ni critères complets rangé dans les brouillons « à compléter » ; repli des sections de la navigation instantané, sans indicateur d'enregistrement.

## v3.9.3 — menu contextuel et suppression des listes (12 décembre 2026)

- Menu contextuel de l'app : un appui long (tactile) ou un clic droit sur un élément ouvre son propre menu (le même que son bouton « ⋯ » : tâche, liste, groupe, note, fiche, journal…), affiché à l'endroit pressé. Sans menu propre : menu général (Ouvrir, Copier le lien, Copier le texte, Rechercher, Ma journée, Retour). Le menu du navigateur n'apparaît plus, sauf dans les champs de saisie et sur un texte sélectionné (copier-coller conservés). Le relâchement après un appui long n'ouvre pas l'élément.
- Suppression des listes : le bouton « ⋯ » des listes et des groupes était invisible sur certains téléphones Android (navigateur annonçant un survol à la souris) ; il est désormais toujours visible sur écran tactile, et l'appui long sur une liste ouvre aussi ses options.
- Compte de test : le jeu de simulation de 6 mois (tâches, journées, revues, objectifs, habitudes, journaux, finances, 153 pièces jointes) a été ajouté au compte de test uniquement, sans rien supprimer de ses données existantes. Les données de Profil et de finances n'arrivent sur un appareil que si leur synchronisation y est activée.

## v3.9.2 — vérifications finales (12 décembre 2026)

- Sécurité serveur : RLS actif sur les 7 tables ; aucune lecture anonyme ; chaque ligne et chaque pièce jointe est réservée à son propriétaire (`owner_id = auth.uid()`, dossier = identifiant du compte) ; bucket privé, 10 Mo par fichier ; fonctions serveur à `search_path` figé ; statistiques d'administration agrégées et refusées hors administrateur.
- Performance : `auth.uid()` évalué une seule fois par requête dans les règles d'accès ; index ajouté sur `push_subscriptions.owner_id`.
- Application publiée : seule la clé publique Supabase y figure ; aucune adresse e-mail, aucune clé secrète ; en-têtes CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy.
- Dépendances : passage à React Router 7 (corrige des failles de redirection et de ReDoS) ; 0 vulnérabilité dans les dépendances de production.
- Données : 2 comptes confirmés ; les objets synchronisés appartiennent tous au compte de test ; aucun objet ni fichier orphelin ; aucun conflit ouvert.

## v3.9.1

- Tableau de bord : retour à la présentation de la 3.8 (Indicateurs, Argent, Raccourcis), sans le bloc « Synthèse des abonnements » ajouté en 3.9. La synthèse des abonnements reste la carte Abonnements et le graphique par catégorie.
- « Taux de conversion » : bouton dans l'en-tête des Ressources matérielles.
- Correctif : la carte Abonnements affichait « 12 000 FCFA » en omettant un abonnement en dollars dès qu'une échéance approchait. Sans taux pour chaque devise, les montants sont maintenant affichés séparément (« 12 000 FCFA · 10,00 $US »).

## v3.9.0

- Connexion : retour systématique sur Ma journée. Si cet appareil était déjà relié à ce compte (puis vidé à la déconnexion), la synchronisation reprend avec les mêmes choix ; sinon un bandeau discret propose de relier l'appareil.
- Séances hermétiques : « Se déconnecter » (bouton rouge en bas des Paramètres) envoie les dernières modifications, ferme la session sur cet appareil seulement, puis retire toutes les données du compte (coffre compris). Seule l'apparence est conservée. Une sauvegarde est proposée, cochée d'office si quelque chose n'est pas enregistré dans le compte (coffre, Profil ou finances non synchronisés, appareil non relié). Si l'envoi échoue, la déconnexion est bloquée, sauf après téléchargement d'une sauvegarde. Un compte qui se connecte sur un appareil contenant les données d'un autre compte ne les reçoit jamais : la synchronisation est suspendue.
- Paramètres : sections Compte, Apparence, Affichage, Date et révisions, Notifications, Données, À propos, avec accès rapide en haut.
- Apparence : Clair, Sombre ou Système, puis le style (clair et/ou sombre), puis la couleur d'accent.
- Navigation : Tâches, Mémoire et Mes listes se réduisent d'un clic (Tâches et Mémoire en rangée d'icônes). L'état est mémorisé.
- Ressources : deux grandes entrées, Ressources financières et Ressources matérielles (outils, comptes, abonnements), avec un récapitulatif en dessous. La liste des abonnements n'a plus de bloc de synthèse : coûts, taux et échéances sont sur le tableau de bord.
- Serveur : RLS (sécurité au niveau des lignes) activé sur `byk_private.push_keys`. Ces clés ne restent lisibles que par les fonctions du serveur.

## v3.8.0

- Disposition : la colonne « Choisis une tâche » disparaît ; la fiche s'ouvre à droite seulement quand une tâche est sélectionnée. Trois colonnes à partir de 1 200 px, sinon la fiche remplace la navigation.
- Planning (ex-Planner) : s'adapte à la largeur réelle de sa zone. Étroit : colonne horaire retirée, l'heure reste dans la carte. Large : frise et « Sans horaire » côte à côte.
- Une seule fenêtre principale : l'offre Pro attend qu'aucune fenêtre, fiche ou éditeur ne soit ouvert et qu'aucune saisie ne soit en cours.
- Tableau de bord : Indicateurs (8), Argent (abonnements, patrimoine), Raccourcis (Rapport PDF, Coffre).
- Recherche : le titre n'apparaît qu'une fois ; l'extrait vient du champ où le mot a été trouvé, avec son emplacement.
- Noms : Habitudes, Planning, Journaux ; lien « Tableau de bord » en haut de la navigation ; version et crédits déplacés dans Paramètres › À propos.
- Connexion : erreurs de retour Google ou de lien e-mail affichées clairement (lien expiré, ouvert dans un autre navigateur, accès refusé par Google, échange de code impossible) ; bouton « Renvoyer l'e-mail de confirmation ».

## v3.7.6

- Correctif : la pastille rouge « En retard » du menu affichait un nombre invisible (règle globale `.is-late` prioritaire). Le validateur de simulation accepte désormais les échéances à venir (occurrences récurrentes suivantes, tâches planifiées). Jeu de démonstration de 6 mois validé et importé avec succès dans une copie locale.

## v3.7.5

- Paramètres › Stockage › **Réinitialiser cet appareil** : télécharge d’abord une sauvegarde complète, demande d’écrire EFFACER, puis efface les données locales (réglages conservés ; Coffre effacé seulement si coché). Bloqué tant que la synchronisation est active, pour que le compte ne renvoie pas les données. Rien n’est effacé sur le serveur.
- Compte de test : `docs/SIMULATION-PROMPT.md` décrit le jeu de données de 6 mois à générer ; `node scripts/validate-simulation.mjs <fichier>` le vérifie (format, références, dates, tailles, absence de secrets) avant tout import.

## v3.7.4

- Correctif : la vue Planner de Ma journée s’affichait en colonnes écrasées (le style de la ligne « Version » du compte réutilisait le nom `byk-plan`) ; renommé `byk-planrow`. Même cause pour les boutons de la barre d’outils des notes (`byk-tool`, partagé avec la grille Mémoire du menu) ; renommés `byk-etool`. Nouvelle vérification e2e du Planner en 412 px.

## v3.7.3

- Accueil : illustration plein écran (`public/art/welcome.webp`, version 960 px sur mobile) derrière la carte en verre dépoli, placée à gauche sur grand écran, centrée sur mobile, assombrie sur les thèmes sombres. La page de connexion ne change pas.

## v3.7.2

- L’application est renommée B.I.KUGAN dans tout ce qui s’affiche (onglet, application installée, accueil, rapport, offre Pro, copyright). Les identifiants techniques (base locale `byakugan-v2`, format de sauvegarde, schéma du rapport JSON) ne changent pas, pour que les données et sauvegardes existantes restent lisibles.

## v3.7.1

- Nouveau logo B.I.KUGAN (œil-cible et nom, B et I en or) : l’encre suit le thème, sombre sur les thèmes clairs, blanc cassé sur les thèmes sombres. Barre latérale, accueil, connexion, rapport, favicon et icônes PWA mis à jour. Fichiers source : `public/brand/logo-horizontal.svg` (thèmes clairs) et `logo-horizontal-dark.svg` (thèmes sombres).

## v3.7.0

- **Accueil et connexion** : au premier lancement sans compte, écran d'accueil (`/bienvenue`), puis page de connexion dédiée (`/connexion`) avec « Continuer avec Google » en premier, e-mail et mot de passe, ou « Continuer sans compte ». Par défaut, aucun compte n'est connecté.
- **Paramètres** : 1. Compte (carte avec bannière, statut, e-mail, fournisseur, version, « Devenir Pro », synchronisation) ; 2. Apparence (plus le plein écran) ; 3. Notifications en grille 3 × 2 ; puis date, révisions, exports et sauvegarde, stockage. Le menu de reprise V1 est retiré (les données V1 ne sont pas touchées).
- **Administration** : le compte administrateur est enregistré côté serveur (table privée, jamais dans le code) et vérifié par le serveur (`byk_is_admin`). Il voit une fenêtre « Administration » avec des chiffres agrégés uniquement (comptes, actifs, objets, opérations, pièces jointes). Les autres comptes sont des utilisateurs.
- **Coffre** (`/coffre`, à la place de « Dash » dans la grille Mémoire ; le tableau de bord reste sur le logo) : pièces d'identité, passeports, permis, cartes, factures, papiers ; photos ou PDF ; vignettes 2 × 2 (floutables), bouton flottant +, dates d'expiration et alerte à 60 jours. **Jamais synchronisé**, exclu des sauvegardes sauf « Sauvegarde avec le coffre… » confirmée ; refus des mots de passe et codes.
- **Pièces jointes des tâches** (fiche › Pièces jointes, 20 Mo par fichier) ; elles apparaissent dans les médias de la liste.
- **Compléments d'une liste** (bouton calques) : Notes, Ressources, Connaissances, Pièces jointes en 2 × 2 avec aperçu léger ; bouton « Liens et applications » vers les sites et applications des ressources liées.
- **Listes de tâches** en cartes aérées avec pastilles.
- **Tracker** : la case à cocher est sur la ligne du titre de chaque tableau (plus de liste séparée) ; **série façon flamme** (jours tenus d'affilée, record, bande des 7 jours, jours libres sans perte) ; état de chaque série (x/y sur 4 semaines, à jour ou en retard).
- **Journaux** : mode **Lire** (mise en page soignée) avec **annotations** (sélectionner un passage → Annoter : surlignage en 4 couleurs et commentaire) ; séparateurs plus visibles ; **taille des autocollants** (curseur, ou touches + et −).
- **Savoirs** : une ligne pour les groupes (Tous, Humain, Monde, Finances), une pour les catégories, une pour les niveaux de maîtrise (couleur et jauge) ; loupe repliable et bouton « Autres filtres ».
- **Recherche repliée** en loupe discrète (Savoirs, Journaux, Objectifs, Ressources) : elle se replie seule quand elle est vide.
- **Biens du patrimoine** : icône (maison, terrain, véhicule, actions, bijoux, équipement…) ou miniature photo (≈ 240 px, gardée dans la fiche, donc sous l'accord « finances »).
- **Rapport** (`/rapport`, Paramètres › Exports, tableau de bord) : période (7 j, 30 j, mois, trimestre, année, dates), synthèse, tâches, objectifs, habitudes, journal, savoirs, finances en option ; **PDF** via « Enregistrer en PDF » du navigateur, **JSON pour IA** (`byakugan-report/1`, documenté) et **Markdown**. Le coffre n'y figure jamais.
- **Plein écran** : demandé au premier toucher (exigence des navigateurs), réglable ; bouton dans la barre du haut et petit bouton discret « Réduire » en plein écran ; application installée en plein écran.
- **Tableau de bord** : 12 indicateurs (ajouts : série, patrimoine estimé, coffre, rapport).


## v3.6.1

- **Offre Pro** : nouvelle illustration (carnet, horloge, aquarelle) en fond de la vignette, assombrie en thème sombre.
- **Tableau de bord** : le brin de lavande est remplacé par un soleil détaillé (dégradé, anneaux, rayons) qui tourne lentement avec un halo qui respire ; immobile si « réduire les animations » est activé.

## Disponible (v3.6.0 — version pilote)

- **Ressources financières** (Ressources › Ressources financières, `/ressources/finances`), sur cet appareil :
  - **Vue d'ensemble** : patrimoine estimé (comptes + possessions + créances attendues − dettes), cartes de comptes, évolution mensuelle des comptes, dépenses depuis le dernier point, dernières opérations.
  - **Comptes et points** : comptes bancaires, mobile money, espèces, épargne, placements ; **point hebdomadaire** qui relève tous les soldes à une date, avec une note.
  - **Bilan** : possessions (valeur estimée), dettes et créances avec remboursements et échéances.
  - **Débiteurs** : profil de risque A à E (95 %, 80 %, 55 %, 30 %, 10 %), réduit en cas de retard (−10 % jusqu'à 30 jours, −25 % jusqu'à 90 jours, −50 % jusqu'à un an, −70 % au-delà) : % et montant de remboursement attendus. Estimation indicative.
  - **Dépenses** : déduites de l'état des comptes entre deux dates (solde de départ + revenus saisis − solde d'arrivée), comparées aux dépenses saisies en détail (par catégorie) ; part non détaillée.
  - Devises jamais additionnées ; total converti seulement avec les taux saisis (jamais en temps réel).
  - Refus des numéros de carte ou de compte complets, codes PIN et mots de passe.
  - Synchronisation : accord distinct (« Inclure mes ressources financières »), désactivé par défaut.
- **Offre Pro** (`/premium`, Paramètres › Compte › Découvrir Pro) : 9 900 FCFA par an (−31 %) ou 1 200 FCFA par mois. Présentée une seule fois par appareil, 2 minutes après l'ouverture (jamais par-dessus un dialogue). **Aucun paiement n'est ouvert** : rien n'est demandé ni prélevé, et toutes les fonctions restent accessibles pendant la version pilote. « Me prévenir » est noté sur l'appareil seulement.
- **Version** affichée dans Compte : Free (version pilote).
- **Connexion** redessinée : carte vitrée sur halo aux couleurs du thème, champs arrondis avec flèche d'envoi, « Continuer avec Google ».
- **Carte de compte** : bannière paysage, avatar (photo Google ou initiales), version, dernière synchro, différences à vérifier.
- **Décor des cartes** : paysage discret au bas des cartes (tableau de bord, Profil, tracker, finances), aux couleurs du thème clair ou sombre, sous le texte. Désactivable (Paramètres › Apparence).
- **Accueil** (Ma journée) : carte du jour avec salutation, anneau de progression et repères (à faire, terminées, reportées).
- **Courbes** : aire en dégradé sous la courbe, grille légère et valeurs sur l'axe.

## v3.5.0 (lot C)

- **Compte** (Paramètres › Compte et synchronisation) : créer un compte par e-mail et mot de passe (8 caractères minimum, confirmation par e-mail), se connecter, mot de passe oublié, ou « Continuer avec Google ».
- **Synchronisation facultative**, activée appareil par appareil. Au premier lien, les données de l'appareil et du compte sont fusionnées (rien n'est supprimé) et l'utilisateur choisit la version prioritaire. Il est invité à exporter une sauvegarde avant.
- **Fusion sûre** : changements sur des champs différents tous gardés ; même champ modifié des deux côtés → la version de l'appareil est gardée et la différence est listée, avec « Prendre l'autre version ».
- **Hors ligne** : tout continue de fonctionner ; les changements partent au retour du réseau. Synchronisation en temps réel quand deux appareils sont ouverts.
- **Profil** (santé, budget) exclu par défaut ; pièces jointes envoyées dans un stockage privé ; l'apparence reste propre à chaque appareil.
- **Se déconnecter** ou **Arrêter sur cet appareil** ne supprime jamais les données locales.

## v3.4.0

- **Courbes arrondies** : toutes les courbes (graphiques, KPI, mesures d'objectifs, mini-courbes) sont lissées par interpolation monotone. La courbe passe par chaque valeur et n'invente jamais de bosse entre deux points.
- **Lisibilité** : lignes, filets et fonds de page un peu plus marqués, dans tous les thèmes.
- **Icône Profil** : silhouette dans un cercle.
- **Copyright** dans la navigation et dans Paramètres › À propos : « © BYAKUGAN · Version pilote · Propulsé par gooroo · Patrick Dali ».
- **Fiabilité** : deux réglages changés coup sur coup ne s'écrasent plus (écriture atomique).
- **Performance** : bibliothèques dans un fichier séparé, gardé en cache d'une version à l'autre ; 29 règles CSS inutilisées supprimées.

## v3.3.0

- **Thème Écran clair (blanc)** : même mise en page, sur un fond blanc pur, sans grain de papier ni teinte beige. Encre presque noire et gris neutres.
- **Couleurs secondaires** (Paramètres › Apparence) : Selon le thème (vives en Écran clair, douces sur papier), Douces ou Vives. Elles s'appliquent aux espaces, aux listes, au tracker et aux pastilles.
- **Couleur d'accent** : Du thème, Violet, Bleu, Turquoise, Vert, Orange ou Rose. Chaque teinte a sa version claire et sa version sombre (contraste ≥ 4,5:1 vérifié). Les graphiques suivent l'accent.

## v3.2.0

- **Navigation 3.2** : après les tuiles Tâches, une section **Mémoire** en grille 3 × 3 : Objectifs · Ressources · Dash, puis Savoirs · Tracker · Journal. En bas, **Profil** remplace Historique.
- **Profil** (`/profil`) : mes ressources personnelles, sur cet appareil (sommeil, poids, taille, dépenses, revenus, activité et leurs 6 KPI).
- **Dash** (`/tableau-de-bord`) : onglets Vue d'ensemble et Évolutions (`/tableau-de-bord/evolutions`), plus un bouton Historique. L'ancienne adresse `/historique/evolutions` redirige vers le Dash.
- **Tracker** : nouveau graphique « Tâches terminées par semaine » (12 semaines), retiré des Évolutions.

## Lot B (v3.1.0)
- **Journaux** (navigation › Journal, `/journaux`) : 7 modèles, chacun avec sa couverture et le titre écrit dessus — Quotidien, Projet, Lecture et apprentissage, Finances et trading, Voyage, Check-list, Page libre. Étagère animée, favoris (journaux et pages), archives, recherche dans les pages (et dans la recherche globale). Chaque page part des blocs du modèle : texte, titre, champ court, nombre avec unité, cases à cocher (avec barre de progression), humeur, étoiles, citation, image, séparateur ; ajouter, insérer, monter, descendre, supprimer. Autocollants déplaçables au doigt, à la souris ou au clavier. Enregistrement au fil de la saisie, page datée et modifiable.
- **Vision board** (Objectifs › Vision board, `/objectifs/vision`) : planche animée avec les images de tes objectifs (sauf celles retirées) et des post-its colorés liés ou non à un objectif ; carrousel défilant en tête des Objectifs. **Diaporama plein écran** (fondu, léger zoom, pause, flèches). **Fonds d'écran** : export PNG de chaque image et post-it aux formats téléphone (1080 × 2340), Fold7 écran externe (1080 × 2520) et Fold7 déplié (2184 × 1968). Une application web ne peut pas changer elle-même le fond d'écran : les images se choisissent ensuite dans la Galerie (diaporama de l'écran verrouillé selon le téléphone).
- **Profil** (anciennement Ressources › Perso) : données horodatées (poids, taille, sommeil, dépenses et revenus mensuels avec devise, activité physique par semaine) et 6 KPI calculés : Poids, IMC (repère OMS, pas un avis médical), Sommeil moyen sur 7 jours, Dépenses mensuelles, Taux d'épargne (revenus − dépenses, même mois et même devise seulement), Activité physique. Tendance, mini-courbe, détail avec courbe, valeurs corrigeables et supprimables. Rien n'est transmis.
- **Dash › Évolutions** (`/tableau-de-bord/evolutions`) : graphiques sur 3, 6 ou 12 mois — pointage du tracker (jours programmés seulement), les 6 KPI perso, mesures des objectifs avec cible, fiches et révisions des Savoirs, coût des abonnements actifs par devise et prélèvements confirmés par mois (un graphique par devise, jamais d'addition entre devises).

## Disponible (v3.0.0 — lot A)
- **Thèmes clairs** : « Papier beige » et « Papier blanc » rejoignent les thèmes existants (Paramètres › Thème).
- **Savoirs** (ex-ATLAS / Connaissances, `/savoirs` ; les anciennes adresses redirigent) : trois catégories avec icône — Humain (Psychologie, Sciences, Santé), Monde (Histoire, Géographie, Mathématiques), Finances (Marchés, Entreprise, Management) — et familles en pastilles filtrantes ; tags avec icône sur chaque fiche ; bouton Réviser dans l'en-tête.
- **Navigation** : section Mémoire en grille 3 × 3 (petites icônes, pastilles de compte).
- **Tracker d'habitudes** (`/tracker`) : habitudes dédiées (icône, couleur, Oui / non ou Mesure en %, tous les jours, certains jours, tous les N jours, date de début) et tâches récurrentes ouvertes. Liste « Aujourd'hui » en tête : cocher, ou saisir un pourcentage. Carte par élément avec grille de 20 semaines (13 sur mobile), série en cours et taux sur 30 jours. Un jour non programmé reste neutre : il n'est jamais compté « non effectué ». Pointer une tâche récurrente termine son occurrence ; annuler la rouvre.
- **Planner dans Ma journée** : onglets Liste | Planner. Bande de la semaine, frise horaire des tâches qui ont une heure de début et une durée (fiche tâche › Horaire), écarts entre créneaux, ligne de l'heure actuelle, créneau en cours mis en évidence ; les tâches sans horaire sont listées à part. L'horaire est recopié sur l'occurrence suivante d'une récurrence.
- **Animations** : apparition des cases du tracker, pointage, barres et indicateurs, horloge du créneau en cours ; désactivées si le système demande moins de mouvement.
- **Journal** : page d'attente ; les 6 modèles arrivent au lot B.

## Disponible (v2.4.0)
- **Tableau de bord** (clic sur le logo BYAKUGAN, `/tableau-de-bord`) : 8 indicateurs cliquables (Ma journée, En retard, 7 prochains jours, Terminées sur 7 jours avec tendance, Objectifs en cours et résultat moyen, Révisions dues, Abonnements par mois en FCFA, Maîtrise ATLAS), graphique des tâches terminées sur 14 jours (info-bulle, tableau pour lecteur d'écran), agenda des 7 prochains jours (échéances, objectifs, renouvellements), objectifs (résultat et actions), charge par liste, niveaux de maîtrise ATLAS, abonnements par catégorie. Tout est calculé sur l'appareil.
- **Navigation compacte** : vues de tâches en tuiles 2 × 4, avec deux nouvelles vues « En retard » (`/en-retard`) et « Récurrentes » (`/recurrentes`) ; espaces Objectifs, Ressources, ATLAS et Réviser en boutons circulaires 2 × 2 avec icônes et couleurs propres ; zone « Mes listes » agrandie, bouton Grouper / Dégrouper (préférence de l'appareil) et Tout replier / Tout déplier.
- **Filtres allégés** : pastilles arrondies plus petites (30 px sur ordinateur, 36 px au doigt).
- **Détails de carnet** : pinceau aquarelle derrière les titres, séparateur à fioriture, brin de lavande, rubans adhésifs, grille pointillée sur les cartes, coin corné de la page.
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
- **Notes enrichies** : éditeur léger avec barre d'outils (titre, sous-titre, gras, italique, listes à puces et numérotées, cases à cocher, citation, code, lien), onglets Écrire/Aperçu, cases cochables dans l'aperçu, images (bouton ou collage) et documents joints, 20 Mo au plus par fichier.
- **ATLAS** : fiches de connaissance indépendantes des tâches. Domaines HUMAN / WORLD / VALUE (catégories proposées et libres), tags, définition, explication, exemples, application, sources, question de rappel actif, réponse de référence, niveau de maîtrise, date d'apprentissage. Recherche, filtres (catégorie, tag, maîtrise, échéance, tâche d'origine), tri, archives.
- **Transformer une note en connaissance** : la note est conservée, la fiche est pré-remplie et modifiable avant validation, le lien vers la tâche et la note d'origine est gardé ; le cycle de révision est proposé. Une connaissance peut être associée à plusieurs tâches, et survit à la suppression de sa tâche.
- **Révisions espacées** : J+1, J+3, J+7, J+14, J+30 comptés depuis J0. Vue Réviser (en retard, aujourd'hui, prochaines, cycle terminé), session question → réponse facultative → réponse de référence → auto-évaluation (Oublié / Partiellement maîtrisé / Maîtrisé), historique complet, rattrapage réaliste en cas de retard, cycle activable, date suivante modifiable, nouveau cycle après J+30. Limite de révisions par session réglable. Une seule tâche « Réviser » peut être ajoutée à Ma journée, sans encombrer les listes.
- **Objectifs SMART** : création guidée en cinq étapes (S, M, A, R, T), brouillon possible à tout moment ; badge « SMART complet » uniquement si les critères nécessaires sont remplis (vérification de complétude, pas de garantie d'atteignabilité). Unités : nombre, %, kg, km, heures, pages, FCFA, autre devise, unité personnalisée ; objectifs à la hausse ou à la baisse. Priorité, domaine personnel, états Brouillon / Actif / En pause / Atteint / Abandonné / Archivé.
- **Deux progressions distinctes, jamais fusionnées** : progression réelle (valeur actuelle de l'indicateur, dépassement et recul conservés, barre bornée 0–100 %) et progression des actions (tâches terminées / tâches éligibles des listes associées, « non calculable » sans tâche ; annulées, corbeille et occurrences récurrentes futures exclues, terminées archivées conservées).
- **Plan d'action** : depuis la fiche objectif, créer, associer, retirer et réordonner des listes (une liste n'a qu'un objectif principal), ajouter des tâches, voir les prochaines échéances et les tâches importantes, ajouter à Ma journée. Une liste peut aussi être rattachée depuis sa propre fenêtre ; la tâche indique l'objectif auquel elle contribue, et un déplacement qui change d'objectif est signalé.
- **Mesures** : chaque mise à jour crée un enregistrement (date, valeur, commentaire), corrigeable ou supprimable ; graphique léger avec la cible en référence, et tableau des mesures.
- **Images de visualisation** : jusqu'à 8 images par objectif, chargées depuis l'appareil (réduites à 1920 px en JPEG avant stockage local). L'une sert de fond fondu à l'en-tête de la fiche et à la carte du catalogue, avec un cadrage vertical réglable ; on peut changer, retirer le fond ou supprimer une image. Les images suivent les sauvegardes JSON et disparaissent avec l'objectif supprimé.
- **Clôture** : à l'atteinte de la cible, validation proposée (jamais automatique) ; bilan (résultat, écart, difficultés, leçons, connaissances à conserver) avec création facultative d'une fiche ATLAS. Clôturer, archiver ou supprimer un objectif ne supprime jamais ses listes ni ses tâches.
- Intégrations objectifs : recherche globale, suggestions de Ma journée (objectifs à 14 jours de leur échéance), notifications (échéance à 7 jours, cible atteinte), historique (objectifs atteints, abandonnés, mesures), export JSON et CSV.
- **Ressources** (navigation › Ressources) : outils, comptes et abonnements. Fiche : nom, type, logo (image) ou emoji, catégorie, utilité, description, site web, lien vers l'application, identifiant de compte non secret, e-mail associé, statut, commentaire. Catégories modifiables (ajout, renommage propagé à toutes les fiches, retrait sans suppression). Archiver, désarchiver, supprimer.
- **Garde-fou secrets** : les champs qui ressemblent à un mot de passe, une phrase de récupération, un code MFA ou une clé API sont signalés et l'enregistrement est refusé ; rappel permanent dans le formulaire et la fiche. Liens limités à `http(s)`, ouverts dans un nouvel onglet sans référent.
- **Ressources et tâches** (plusieurs-à-plusieurs, sans copie) : depuis la fiche ressource, créer une action (vraie tâche, liste Tâches par défaut ou liste choisie), associer une tâche existante, retirer une association, ajouter à Ma journée ; depuis la fiche tâche, section Ressources (associer, retirer, créer). Dupliquer une tâche garde ses ressources ; la purger retire seulement l'association. Supprimer une ressource ne supprime jamais ses tâches.
- **Ressources et objectifs** : association directe depuis la ressource ou l'objectif ; les objectifs « concernés » incluent aussi ceux des listes des tâches liées.
- **Abonnements** : offre, prix, devise, fréquence (hebdomadaire, mensuelle, trimestrielle, semestrielle, annuelle, personnalisée), souscription, prochain renouvellement, automatique ou manuel, statut (actif, essai, suspendu, résiliation programmée, expiré, résilié), date de rappel, lien de gestion ou de résiliation.
- **Synthèse des coûts** : coût mensuel et annuel normalisés (estimations), nombre d'abonnements actifs, essais distingués (coût s'ils sont conservés), prochains renouvellements à 30 jours, répartition par catégorie. Résiliés, expirés et suspendus exclus des dépenses actives. Prélèvements réellement confirmés affichés à part.
- **Devises** : FCFA (XOF) par défaut, montant et devise d'origine conservés. Les devises différentes ne sont jamais additionnées sans taux ; un taux saisi à la main et daté permet un total converti, présenté comme non actualisé (repère proposé : parité fixe 1 € = 655,957 FCFA).
- **Utilité** : note sur 5, commentaire, date, décision facultative (conserver, réévaluer, résilier) et historique. L'application ne résilie ni ne paie jamais rien.
- **Renouvellements** : notification à la date de rappel (sinon 7 jours avant), y compris fin d'essai ; badge dans la navigation. Confirmation manuelle d'un renouvellement réel (montant prélevé historisé, prochaine date avancée d'une période, rattrapage si plusieurs périodes manquées). Tâche de renouvellement ou de réévaluation liée, sans doublon tant qu'elle est ouverte.
- Intégrations ressources : recherche globale, notifications (désactivables), historique (ressources archivées, prélèvements), export JSON et CSV (`byakugan-ressources-*.csv`, `byakugan-prelevements-*.csv`).
- 7 thèmes, texture papier, grand texte, mouvement réduit respecté.
- PWA installable, hors ligne, mise à jour proposée.
- Dispositions 1/2/3 panneaux, continuité au pliage.

## Limites connues
- **Données sur un seul appareil** : pas de compte ni de synchronisation. Effacer les données du navigateur efface tout, d'où l'importance des exports réguliers. Pour réduire ce risque, l'application demande au navigateur de rendre le stockage persistant.
- **Rappels** : pas de serveur de push. Une notification de l'appareil ne s'affiche que si l'application est ouverte ; sinon le rappel apparaît dans le centre de notifications à l'ouverture.
- **Pièces jointes** : stockées sur l'appareil uniquement et incluses dans l'export JSON, qui peut donc devenir volumineux. Pas de prévisualisation des PDF dans l'application : le document s'ouvre ou se télécharge.
- **Images externes** : non affichées (seuls les fichiers joints s'affichent, politique de sécurité). Les liens n'acceptent que `https:` et `mailto:`.
- **Objectifs** : un seul objectif principal par liste ; pas de sous-objectifs.
- **Ressources** : la détection des secrets est volontairement ciblée (formats de clés connus, « mot de passe : … », phrases de 12 à 24 mots) : elle ne remplace pas la vigilance. Les taux de conversion sont saisis à la main. Aucune connexion aux banques ou aux fournisseurs : les prélèvements sont ceux que tu confirmes. Le bouton « Préparer un prompt » arrive avec la phase 6.
- **ATLAS** : pas encore de carte graphique des relations entre connaissances ; les liens se font par tâche d'origine, tâches associées, catégorie et tags.
- Pas de glisser-déposer : l'ordre se change par Monter/Descendre (accessible au clavier et au lecteur d'écran).
- Testé dans Chromium (Playwright) aux tailles Fold7. **Pas encore testé sur un Fold7 physique.**

## Phases restantes (cahier des charges)
6. Passerelles de prompts IA (copie manuelle, aucune transmission automatique).
7. Volet sécurité : comptes Supabase, synchronisation, push serveur. Au préalable, corriger l'avertissement RLS sur `byk_private.push_keys` du projet Supabase.
