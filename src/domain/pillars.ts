export const PILLARS = [
  { id: 'cognition', label: 'Cognition' },
  { id: 'knowledge', label: 'Knowledge' },
  { id: 'discipline', label: 'Discipline' },
  { id: 'business', label: 'Business' },
  { id: 'finance', label: 'Finance' },
  { id: 'body', label: 'Body' },
] as const;
export const pillarLabel = (id: string | null | undefined) => PILLARS.find((p) => p.id === id)?.label ?? null;

export const CAPTURE_TYPES = [
  { id: 'idea', label: 'Idée' },
  { id: 'reflection', label: 'Réflexion' },
  { id: 'question', label: 'Question' },
  { id: 'belief', label: 'Hypothèse' },
  { id: 'concept', label: 'Concept' },
  { id: 'action', label: 'Action' },
  { id: 'measure', label: 'Mesure' },
  { id: 'source', label: 'Source' },
] as const;
export const captureTypeLabel = (id: unknown) => CAPTURE_TYPES.find((t) => t.id === id)?.label ?? null;

export const THOUGHT_STATES = [
  { id: 'inbox', label: 'À trier' },
  { id: 'explore', label: 'À explorer' },
  { id: 'act', label: 'À agir' },
  { id: 'deferred', label: 'Différé' },
  { id: 'archived', label: 'Archivé' },
] as const;
