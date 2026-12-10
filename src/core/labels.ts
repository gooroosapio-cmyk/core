/**
 * Noms affichés des organes et fonctions.
 * Les identifiants internes (clés) restent ceux du cahier des charges (pilot, vision, atlas…)
 * pour conserver la traçabilité avec les règles PIL-xx, VIS-xx, AT-REV, SYN-xx et la recette T01–T55.
 * Renommer un organe = modifier uniquement ce fichier.
 */
export const ORGANS = {
  pilot:     { name: 'FOCUS',   tagline: 'Que faire maintenant', spec: 'PILOT' },
  vision:    { name: 'HORIZON', tagline: 'Direction et stratégie', spec: 'VISION' },
  atlas:     { name: 'CORTEX',  tagline: 'Savoirs et révisions', spec: 'ATLAS' },
  ideas:     { name: 'FORGE',   tagline: 'Laboratoire de pensée', spec: 'IDEAS' },
  rhythm:    { name: 'PULSE',   tagline: 'Discipline et routines', spec: 'RHYTHM' },
  evolution: { name: 'PRISME',  tagline: 'Mesure des six piliers', spec: 'EVOLUTION' },
} as const;

export const FUNCTIONS = {
  capture:   { name: 'ÉCLAIR',  tagline: 'Capturer une pensée', spec: 'Capture universelle' },
  inbox:     { name: 'SAS',     tagline: 'À trier', spec: 'Boîte de réception' },
  search:    { name: 'SCAN',    tagline: 'Recherche globale', spec: 'Recherche globale' },
  memory:    { name: 'ENGRAM',  tagline: 'Mémoire personnelle', spec: 'NEURAL MEMORY' },
  profile:   { name: 'CODEX',   tagline: 'Référentiel R01–R10', spec: 'Profil personnel' },
  coreLink:  { name: 'NEXUS',   tagline: 'Liaison avec CORE', spec: 'CORE LINK' },
  session:   { name: 'PLONGÉE', tagline: 'Session de concentration', spec: 'Session de concentration' },
  act:       { name: 'Action',  tagline: 'Prochaine action, missions, échéances', spec: 'Perspective Agir' },
  orbit:     { name: 'Orbite',  tagline: 'Vision globale et relations', spec: 'Perspective Panorama' },
} as const;

export type OrganId = keyof typeof ORGANS;
