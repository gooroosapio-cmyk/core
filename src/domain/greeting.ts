/**
 * Prénom de la salutation : celui du profil du compte (serveur), sinon celui des réglages (installation sans compte),
 * sinon le premier mot du nom fourni par Google.
 */
export function greetName(s: { firstName?: string }, account?: { firstName?: string; name?: string } | null): string {
  const fromAccount = (account?.firstName ?? '').trim();
  if (fromAccount) return fromAccount;
  const own = (s.firstName ?? '').trim();
  if (own) return own;
  return (account?.name ?? '').trim().split(/\s+/)[0] ?? '';
}

/** « Bonjour, Prénom ! » le matin, « Bon après-midi » à partir de 12 h, « Bonsoir » à partir de 18 h. */
export function greeting(hour: number, name: string): string {
  const hello = hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
  return name ? `${hello}, ${name} !` : `${hello} !`;
}
