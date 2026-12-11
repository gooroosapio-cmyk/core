import { GOLD, WORD_PATHS } from './brandPaths';

/**
 * Logo B.I.KUGAN. L'encre suit le thème (currentColor = --ink : sombre sur les
 * thèmes clairs, blanc cassé sur les thèmes sombres) ; le B et le I restent or.
 * variant « mark » : l'œil seul ; « full » : l'œil et le nom.
 */
export function BrandLogo({ variant = 'mark', height = 32, className, title }: {
  variant?: 'mark' | 'full'; height?: number; className?: string; title?: string;
}) {
  const full = variant === 'full';
  const vb = full ? '0 0 418 80' : '2 0 124 80';
  const [, , w, h] = vb.split(' ').map(Number);
  return (
    <svg
      className={['byk-logo', className].filter(Boolean).join(' ')}
      viewBox={vb} height={height} width={Math.round((height * w) / h)}
      role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} focusable="false"
    >
      <g fill="none" stroke="currentColor" strokeLinejoin="miter">
        <path strokeWidth="5" d="M88 15C61 1 32 13 7 40C40 76 87 76 121 40L102 22" />
        <path strokeWidth="3.5" d="M84 23C60 12 38 23 19 40C44 65 83 65 109 40L94 28" />
        <g strokeWidth="2.8">
          <path d="M42 36A23 23 0 0 1 59 18M69 18A23 23 0 0 1 86 36M86 44A23 23 0 0 1 69 62M59 62A23 23 0 0 1 42 44" />
          <path d="M49 36A16 16 0 0 1 59 25M69 25A16 16 0 0 1 79 36M79 44A16 16 0 0 1 69 55M59 55A16 16 0 0 1 49 44" />
        </g>
        <path strokeWidth="3.5" d="M64 14V29M64 51V66M39 40H53M75 40H89" />
      </g>
      <path fill="currentColor" fillRule="evenodd" d="M77 40a13 13 0 1 1-26 0a13 13 0 1 1 26 0M71 40a7 7 0 1 0-14 0a7 7 0 1 0 14 0" />
      {full && (
        <g fill="currentColor" transform="translate(154 54)">
          {WORD_PATHS.map((p, i) => <path key={i} d={p.d} fill={p.gold ? GOLD : undefined} />)}
        </g>
      )}
    </svg>
  );
}
