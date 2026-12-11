# Fonctionnalités, limites et suite

## Disponible (v2.1.0)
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
- 7 thèmes, texture papier, grand texte, mouvement réduit respecté.
- PWA installable, hors ligne, mise à jour proposée.
- Dispositions 1/2/3 panneaux, continuité au pliage.

## Limites connues
- **Données sur un seul appareil** : pas de compte ni de synchronisation. Effacer les données du navigateur efface tout, d'où l'importance des exports réguliers. Pour réduire ce risque, l'application demande au navigateur de rendre le stockage persistant.
- **Rappels** : pas de serveur de push. Une notification de l'appareil ne s'affiche que si l'application est ouverte ; sinon le rappel apparaît dans le centre de notifications à l'ouverture.
- **Pièces jointes** : stockées sur l'appareil uniquement et incluses dans l'export JSON, qui peut donc devenir volumineux. Pas de prévisualisation des PDF dans l'application : le document s'ouvre ou se télécharge.
- **Images externes** : non affichées (seuls les fichiers joints s'affichent, politique de sécurité). Les liens n'acceptent que `https:` et `mailto:`.
- **ATLAS** : pas encore de carte graphique des relations entre connaissances ; les liens se font par tâche d'origine, tâches associées, catégorie et tags.
- Pas de glisser-déposer : l'ordre se change par Monter/Descendre (accessible au clavier et au lecteur d'écran).
- Testé dans Chromium (Playwright) aux tailles Fold7. **Pas encore testé sur un Fold7 physique.**

## Phases restantes (cahier des charges)
4. Objectifs SMART (deux progressions distinctes).
5. Ressources et abonnements (FCFA). Ces fiches ne stockent jamais de mots de passe, phrases de récupération, codes MFA ni clés API.
6. Passerelles de prompts IA (copie manuelle, aucune transmission automatique).
7. Volet sécurité : comptes Supabase, synchronisation, push serveur. Au préalable, corriger l'avertissement RLS sur `byk_private.push_keys` du projet Supabase.
