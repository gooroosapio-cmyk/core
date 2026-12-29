// Notifications B.I.KUGAN, application fermée. Source : supabase/functions/byk-notify/index.ts (assemblée par `npm run build:push`).
//   GET                    → clé publique d'envoi
//   POST {test, endpoint}  → notification d'essai vers l'appareil du compte connecté (jeton de l'utilisateur)
//   POST + x-cron-secret   → chaque minute : ce qui est dû, pour chaque compte ayant un appareil inscrit
// Le contenu est chiffré pour l'appareil (RFC 8291) : le service de notification du navigateur ne peut pas le lire.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { serverPushes } from '../../../src/domain/serverPush';

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void };
interface Sub { id: string; owner_id: string; endpoint: string; p256dh: string; auth: string; failures: number }
interface Keys { public_key: string; private_key: string }

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const url = Deno.env.get('SUPABASE_URL')!;
const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

async function send(k: Keys, subs: Sub[], payload: unknown): Promise<{ ok: number; retry: boolean }> {
  let ok = 0, retry = false;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload),
        { vapidDetails: { subject: url, publicKey: k.public_key, privateKey: k.private_key }, TTL: 12 * 3600, urgency: 'high', timeout: 8000 });
      ok++;
      await db.from('push_subscriptions').update({ last_ok_at: new Date().toISOString(), failures: 0 }).eq('id', s.id);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode ?? 0;
      // Inscription périmée ou refusée : retirée ; l'application se réinscrit à sa prochaine ouverture.
      if ([400, 403, 404, 410].includes(code) || s.failures >= 20) await db.from('push_subscriptions').delete().eq('id', s.id);
      else { retry = true; await db.from('push_subscriptions').update({ failures: s.failures + 1 }).eq('id', s.id); }
    }
  }));
  return { ok, retry };
}

async function runAccount(owner: string, mine: Sub[], k: Keys, now: Date): Promise<number> {
  const { data, error } = await db.rpc('byk_push_data', { p_owner: owner });
  if (error) throw new Error(error.message);
  const { data: log, error: e2 } = await db.from('notification_log').select('dedupe_key').eq('owner_id', owner).gte('sent_at', new Date(now.getTime() - 14 * 864e5).toISOString());
  if (e2) throw new Error(e2.message);
  let n = 0;
  for (const p of serverPushes(data, now, new Set((log ?? []).map((l: { dedupe_key: string }) => l.dedupe_key)))) {
    // Réservé avant l'envoi : deux passages simultanés n'envoient pas deux fois.
    const { data: fresh } = await db.from('notification_log').upsert(p.ids.map((id) => ({ owner_id: owner, dedupe_key: id, category: p.tag.split(':')[0], ordinary: false })),
      { onConflict: 'owner_id,dedupe_key', ignoreDuplicates: true }).select('dedupe_key');
    if (!fresh?.length) continue;
    const { ids: _ids, ...payload } = p;
    const r = await send(k, mine, payload);
    n += r.ok;
    // Aucun appareil joint, panne passagère : on réessaie à la minute suivante.
    if (!r.ok && r.retry) await db.from('notification_log').delete().eq('owner_id', owner).in('dedupe_key', p.ids);
  }
  return n;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { data: ks } = await db.rpc('byk_push_keys');
    const k = ks?.[0] as Keys | undefined;
    if (!k) return json({ error: 'clés absentes' }, 500);
    if (req.method === 'GET') return json({ publicKey: k.public_key });

    const secret = req.headers.get('x-cron-secret');
    if (secret) {
      const { data: want } = await db.rpc('byk_cron_secret');
      if (!want || secret !== want) return json({ error: 'refusé' }, 401);
      const { data: subs } = await db.from('push_subscriptions').select('id,owner_id,endpoint,p256dh,auth,failures');
      const by = new Map<string, Sub[]>();
      for (const s of (subs ?? []) as Sub[]) by.set(s.owner_id, [...(by.get(s.owner_id) ?? []), s]);
      const now = new Date();
      let sent = 0, failed = 0;
      for (const [owner, mine] of by) {
        // Un compte en erreur n'empêche pas les autres.
        try { sent += await runAccount(owner, mine, k, now); } catch (e) { failed++; console.error('byk-notify', (e as Error).message); }
      }
      return json({ owners: by.size, sent, failed });
    }

    const body = await req.json().catch(() => ({}));
    if (!body.test) return json({ error: 'refusé' }, 401);
    const { data: u } = await db.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, ''));
    if (!u?.user) return json({ error: 'non authentifié' }, 401);
    const { data: subs } = await db.from('push_subscriptions').select('id,owner_id,endpoint,p256dh,auth,failures').eq('owner_id', u.user.id).eq('endpoint', String(body.endpoint ?? ''));
    const r = await send(k, (subs ?? []) as Sub[], { tag: 'essai', title: 'Notification d’essai', body: 'Envoyée par le serveur : tes rappels arriveront même application fermée.', url: '/notifications', actions: [] });
    return json({ sent: r.ok });
  } catch (e) {
    console.error('byk-notify', (e as Error).message);
    return json({ error: 'erreur' }, 500);
  }
});
