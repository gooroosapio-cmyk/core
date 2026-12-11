# Fonctionnalités, limites et suite

## Disponible (v2.3.0)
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
