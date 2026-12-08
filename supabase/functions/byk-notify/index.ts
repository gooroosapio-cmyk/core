// Fonction serveur des relances BYAKUGAN (RLY01, RLY03, RLY04, RLY05, RLY09).
// Appelée toutes les 15 min par pg_cron (en-tête x-cron-secret), ou par l'application pour :
//   GET  → clé publique VAPID ;  POST {test:true} avec le jeton de l'utilisateur → notification d'essai.
// Les messages ne contiennent aucun contenu personnel. Les fichiers notify/rhythm/revision/dates
// sont copiés depuis src/domain par scripts/sync-edge.sh (même logique que l'application).
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { plan, type Obj } from './notify.ts';

const SUBJECT = 'https://jupdwgskmfpgrffbhctt.supabase.co';
const TYPES = ['routine', 'occurrence', 'notification_pref', 'decision', 'knowledge', 'review_log', 'setting'];
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// deno-lint-ignore no-explicit-any
type Db = any;
async function keys(db: Db): Promise<{ public_key: string; private_key: string }> {
  let { data } = await db.rpc('byk_push_keys');
  if (!data?.length) {
    const k = webpush.generateVAPIDKeys();
    await db.rpc('byk_push_keys_init', { p_public: k.publicKey, p_private: k.privateKey });
    ({ data } = await db.rpc('byk_push_keys'));
  }
  return data[0];
}

// deno-lint-ignore no-explicit-any
async function send(db: Db, k: { public_key: string; private_key: string }, subs: any[], payload: Record<string, string>) {
  let ok = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload),
        { vapidDetails: { subject: SUBJECT, publicKey: k.public_key, privateKey: k.private_key }, TTL: 3600, urgency: 'normal' });
      ok += 1;
      await db.from('push_subscriptions').update({ last_ok_at: new Date().toISOString(), failures: 0 }).eq('id', s.id);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('id', s.id);
      else await db.from('push_subscriptions').update({ failures: (s.failures ?? 0) + 1 }).eq('id', s.id);
    }
  }
  return ok;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  try {
    const k = await keys(db);
    if (req.method === 'GET') return json({ publicKey: k.public_key });
    const body = await req.json().catch(() => ({}));

    if (body.test) {
      const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
      const { data: u } = await db.auth.getUser(jwt);
      if (!u?.user) return json({ error: 'non authentifié' }, 401);
      const { data: subs } = await db.from('push_subscriptions').select('*').eq('owner_id', u.user.id);
      const n = await send(db, k, subs ?? [], { title: 'BYAKUGAN', body: 'Notification d’essai : les rappels fonctionnent sur cet appareil.', url: '/reglages', tag: 'test' });
      return json({ sent: n, devices: subs?.length ?? 0 });
    }

    const { data: secret } = await db.rpc('byk_cron_secret');
    if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'refusé' }, 401);

    const { data: subs } = await db.from('push_subscriptions').select('*');
    // deno-lint-ignore no-explicit-any
    const owners = [...new Set((subs ?? []).map((s: any) => s.owner_id))] as string[];
    const now = new Date();
    const since = new Date(now.getTime() - 36 * 3600 * 1000).toISOString();
    const dayStart = `${now.toISOString().slice(0, 10)}T00:00:00Z`; // Africa/Abidjan = UTC
    let total = 0;
    for (const owner of owners) {
      const { data: rows } = await db.from('objects').select('id,type,data,created_at').eq('owner_id', owner).eq('deleted', false).in('type', TYPES);
      const objs: Obj[] = (rows ?? []).map((r: { id: string; type: string; data: Record<string, unknown>; created_at: string }) => ({ id: r.id, type: r.type, data: r.data, createdAt: r.created_at }));
      const { data: log } = await db.from('notification_log').select('dedupe_key,ordinary,sent_at').eq('owner_id', owner).gte('sent_at', since);
      const sent = new Set<string>((log ?? []).map((l: { dedupe_key: string }) => l.dedupe_key));
      const ordinaryToday = (log ?? []).filter((l: { ordinary: boolean; sent_at: string }) => l.ordinary && l.sent_at >= dayStart).length;
      // deno-lint-ignore no-explicit-any
      const mine = (subs ?? []).filter((s: any) => s.owner_id === owner);
      for (const p of plan(objs, now, sent, ordinaryToday)) {
        const { error } = await db.from('notification_log').insert({ owner_id: owner, dedupe_key: p.key, category: p.category, ordinary: p.ordinary });
        if (error) continue; // déjà envoyé (dédoublonnage par occurrence)
        total += await send(db, k, mine, { title: p.title, body: p.body, url: p.url, tag: p.key });
      }
    }
    return json({ owners: owners.length, sent: total });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
