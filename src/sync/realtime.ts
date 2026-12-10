import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

/**
 * Temps réel (complément du moteur de synchro) : un changement de `objects` pour ce compte sur le serveur
 * déclenche un PULL rapide. Le contenu du message n'est pas utilisé : la source de vérité reste byk_pull
 * (curseur, conflits, idempotence). Sans réseau ou si le canal échoue, la synchro périodique prend le relais.
 * L'isolation est assurée par la RLS de `objects` (un compte ne reçoit que ses propres lignes).
 */
export function watchServerChanges(client: SupabaseClient, ownerId: string, onChange: () => void, debounceMs = 800): () => void {
  let t: ReturnType<typeof setTimeout> | undefined;
  const fire = () => { clearTimeout(t); t = setTimeout(onChange, debounceMs); };
  let ch: RealtimeChannel | null = client
    .channel(`byk-objects-${ownerId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'objects', filter: `owner_id=eq.${ownerId}` }, fire)
    .subscribe((status) => { if (status === 'SUBSCRIBED') fire(); });
  return () => { clearTimeout(t); if (ch) { void client.removeChannel(ch); ch = null; } };
}
