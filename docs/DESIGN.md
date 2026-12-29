# Règles d'interface (B.I.KUGAN)

Source : audit « rendre l'interface lisible sur l'écran fermé du Fold » (29 décembre 2026), d'après Material 3, WCAG 2.2 et Android. Sur le web, 1 dp = 1 px CSS. À appliquer à chaque nouvel écran.

## Largeurs
- Compact : moins de 600 px (Fold7 plié). Moyen : 600 à 839 px. Étendu : 840 px et plus (Fold7 déplié ≈ 832–984 px : liste à gauche, fiche à droite).
- Sous 400 px : chaque ligne passe en deux étages (titre, puis infos).
- Rien ne doit défiler horizontalement à 320 px (WCAG 1.4.10).

## Texte
| Usage | Taille / interligne | Graisse |
|---|---|---|
| Titre d'écran | 22 / 28 px | moyenne |
| Titre de section | 14 / 20 px | moyenne |
| Titre de tâche, texte courant | 16 / 24 px | normale ou moyenne |
| Infos secondaires | 14 / 20 px | normale |
| Pastilles, compteurs, aide d'un champ | 12 / 16 px | moyenne |
| Boutons | 14 / 20 px | moyenne |

- Une police de lecture, 3 tailles au plus par écran.
- Police manuscrite : logo et « Bonjour » seulement, jamais un titre qui peut être long.
- Pas de capitales sur plusieurs mots.

## Espacements
- Grille de 4 px : 4, 8, 12, 16, 24.
- Marges gauche et droite : 16 px en compact. 24 px entre deux sections ; 12 à 16 px dans une carte.

## Cibles tactiles
- 48 × 48 px pour tout ce qui se touche, 8 px d'écart. Minimum absolu 24 × 24 px (WCAG 2.5.8).
- Case à cocher d'une tâche : cercle visible de 20 à 24 px, zone touchable de 48 px.

## Fiches
- En-tête : retour 48 px, titre sur toute la largeur restante, menu « ··· » ; infos sur une ligne dessous.
- Propriétés : lignes de 52 px, libellé à gauche, valeur à droite ; 2 à 4 choix en boutons segmentés.
- N'afficher que les rubriques remplies, avec « + Ajouter une rubrique ».
- Saisie minimale : un objectif = titre, cible, date limite ; une mesure = la valeur.
- Filtres en compact : 3 pastilles rapides et un bouton « Filtres · N ».

## Champs et ajout
- Champ : 48 px (56 au plus), texte saisi en 16 px, libellé toujours visible.
- Beaucoup de réglages : lignes de 56 px, libellé à gauche, valeur à droite.
- Ajout : bouton rond « + » de 56 px en bas à droite, feuille d'ajout rapide (titre d'abord).

## Couleurs
- Contraste du texte ≥ 4,5:1 (3:1 pour 24 px et plus).
- Bouton principal : fond plein foncé, texte blanc. Bouton désactivé : gris, pas d'accent pâle sous un texte blanc.
- Rouge seulement pour un vrai retard, en texte ou petite pastille.

## Aide
- Une phrase de 12 mots au plus par écran, ou une icône « i » qui ouvre l'explication.
- État vide : une ligne et un bouton. Bouton : un verbe et un nom.

## Revue en 3 questions
1. La première tâche est-elle visible sans défiler ?
2. Un texte d'aide dépasse-t-il une ligne ?
3. Chaque élément touchable fait-il 48 px ?
