/** Prénom de la salutation : celui saisi dans les Paramètres, sinon le premier mot du nom du compte (Google). */
export function greetName(s: { firstName?: string }, accountName?: string | null): string {
  const own = (s.firstName ?? '').trim();
  if (own) return own;
  return (accountName ?? '').trim().split(/\s+/)[0] ?? '';
}

/** « Bonjour, Prénom ! » selon l'heure ; sans prénom connu : « Bonjour ! ». */
export function greeting(hour: number, name: string): string {
  const hello = hour < 5 ? 'Bonne nuit' : hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
  return name ? `${hello}, ${name} !` : `${hello} !`;
}
