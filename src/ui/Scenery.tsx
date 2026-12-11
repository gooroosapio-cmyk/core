/**
 * Paysage décoratif (ciel, soleil, montagnes, collines) dessiné aux couleurs du thème actif,
 * clair ou sombre : aucune image externe, aucun texte. Purement décoratif (aria-hidden).
 */
export function Scenery({ className = '', sun = true }: { className?: string; sun?: boolean }) {
  return (
    <svg className={`byk-scene ${className}`} viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice" aria-hidden focusable="false">
      <rect className="byk-scene__sky" width="400" height="160" />
      {sun && <circle className="byk-scene__sun" cx="292" cy="78" r="34" />}
      <path className="byk-scene__m1" d="M0 112 L52 62 L86 90 L132 40 L178 92 L214 70 L262 108 L306 56 L352 96 L400 66 V160 H0Z" />
      <path className="byk-scene__m2" d="M0 124 C40 104 70 100 104 112 C140 124 168 96 206 98 C244 100 266 124 306 118 C346 112 368 100 400 106 V160 H0Z" />
      <path className="byk-scene__m3" d="M0 140 C46 126 92 130 134 138 C178 146 214 128 258 130 C302 132 340 146 400 136 V160 H0Z" />
      <g className="byk-scene__trees">
        <path d="M30 136 l6 -16 l6 16Z M44 138 l5 -13 l5 13Z M352 132 l6 -17 l6 17Z M366 135 l5 -12 l5 12Z" />
      </g>
    </svg>
  );
}
