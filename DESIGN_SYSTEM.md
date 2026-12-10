# Design system — Carnet modulaire

Source : pack graphique V2 (Drive `tokens/byakugan.css`, `components/patterns.html`, `fonts/`). Repris dans `src/ui/tokens.css`.

## Couleurs (tokens V2)
Papier `#F6F3EB`, surface `#FFFCF6`, encre `#222422`, accents Violet `#6750A4` / Sauge `#3F6B55` / Bleu `#2F6393`. Modes Clair / Sombre / Système → **six thèmes** (3 accents × 2 modes) ; variantes sombres définies par le pack.

## Typographie
| Rôle | Police | Usage |
|---|---|---|
| `BykHand` | Titres-Carnet (URW Z003) | Titres et petites annotations uniquement |
| `BykBody` | Texte (DejaVu Sans) | Texte courant, chiffres, formulaires |
Sous-ensembles WOFF2 (≈ 85 Ko au total) ; licences dans `public/fonts/LICENSES.md`.

## Mise en page (largeur réelle de fenêtre)
| Largeur | Disposition |
|---|---|
| < 700 px (Fold fermé) | Barre inférieure FOCUS · CORTEX · FORGE · Plus, bouton ÉCLAIR flottant |
| 700–899 px | Rail latéral, une colonne ; le détail remplace la liste |
| ≥ 900 px (Fold déplié, ordinateur) | Rail + liste/détail côte à côte |
La bascule est en CSS : aucun composant n'est démonté au pliage (page, sélection, brouillon, session préservés). L'objet sélectionné est dans l'URL.

## Accessibilité
Cibles ≥ 44 px, focus visible 3 px, `forced-colors`, mouvement réduit, texte agrandi (112,5 %), lien d'évitement, libellés explicites, raccourci clavier `N` (capture) et `Ctrl+Entrée` (enregistrer).

## Composants
`byk-card`, `byk-btn` (+ `--primary`, `--danger`), `byk-input`, `byk-field`, `byk-dialog` (feuille inférieure sur mobile), `byk-badge`, `byk-table`, `byk-tabs`, `byk-sync` (état de synchro), `byk-split` (liste/détail).

## Écarts connus
- Icônes : tracés provisoires (`src/ui/Icon.tsx`) ; les 72 SVG du pack seront intégrés au Lot 1.
- Logo : marque et logotype du pack V2 (`public/brand/`) ; icônes d'application générées depuis `logo-mark.svg` (fond papier, zone sûre respectée pour les icônes masquables).
- Illustrations et textures du pack : non encore intégrées.
