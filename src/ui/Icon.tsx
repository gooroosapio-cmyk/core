/**
 * Icônes au trait — tracés du pack graphique V2 (icons/*.svg, grille 24 px, trait 1,8 px).
 * Intégrées inline pour hériter de currentColor. Les entrées marquées « local » sont complémentaires.
 */
const P: Record<string, string> = {
  // pack V2 (organes) — noms affichés : FOCUS, HORIZON, CORTEX, FORGE, PULSE, PRISME
  focus: 'M3 11 12 3l9 8M5 10v11h14V10M9 21v-7h6v7',
  horizon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 10v4m-2-2h4',
  cortex: 'M3 4h7l2 2 2-2h7v16h-7l-2 2-2-2H3ZM12 6v16',
  forge: 'M8 17h8M9 21h6M8 14a6 6 0 1 1 8 0v3H8Z',
  pulse: 'M2 13h4l3-8 5 15 3-8h5',
  prisme: 'M3 3v18h18M6 16l4-5 4 2 6-8',
  // pack V2 (utilitaires)
  engram: 'M12 3a9 9 0 1 0 9 9M12 7v5l3 3M17 3l4 4M21 3l-4 4',
  codex: 'M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2ZM5 19a2 2 0 0 1 2-2h12M9 7h6M9 11h4',
  nexus: 'M6 6a3 3 0 1 0 0 .01M18 18a3 3 0 1 0 0 .01M8 8l8 8M18 6a3 3 0 1 0 0 .01M6 18a3 3 0 1 0 0 .01',
  inbox: 'M5 3h14l3 11v7H2v-7ZM2 14h6l2 3h4l2-3h6',
  search: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14M15 15l6 6',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  sync: 'M4 8a9 9 0 0 1 15-2l2 2M21 3v5h-5M20 16A9 9 0 0 1 5 18l-2-2M3 21v-5h5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  plus: 'M12 4v16M4 12h16',
  close: 'M5 5l14 14M19 5 5 19',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',
  check: 'M4 12l5 5L20 6',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 4l14 8-14 8Z',
  // local
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  pin: 'M9 4h6l-1 6 4 3H6l4-3zM12 13v8',
  calendar: 'M4 5h16v16H4ZM4 10h16M8 3v4M16 3v4M8 14h3v3H8Z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  timer: 'M10 2h4M12 8v5l3 2M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16',
  journal: 'M6 3h12v18H6zM9 7h6M9 11h6M9 15h4',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  back: 'M19 12H5M11 6l-6 6 6 6',
};
export function Icon({ name, size = 24, label }: { name: keyof typeof P | string; size?: number; label?: string }) {
  return (
    <svg className="byk-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" role={label ? 'img' : undefined}
      aria-label={label} aria-hidden={label ? undefined : true}>
      <path d={P[name] ?? P.more} />
    </svg>
  );
}
