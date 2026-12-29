// Outils communs aux parcours : serveur local, compte simulé (aucun appel réel), audit axe, bilan.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
export const { chromium } = require('playwright');
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const PORT = Number(process.env.BYK_PORT ?? 4179);
export const BASE = `http://localhost:${PORT}`, SHOTS = 'docs/screenshots';
export const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
export const results = [];
export const check = (name, ok, info = '') => { results.push({ name, ok, info }); console.log(`${ok ? '✓' : '✗'} ${name}${info ? ` — ${info}` : ''}`); };

export async function waitServer() {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) return; } catch { /* attente */ } await new Promise((r) => setTimeout(r, 250)); }
  throw new Error('preview non démarré');
}
export async function axe(page, label) {
  await page.addScriptTag({ content: axeSource });
  const r = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => `${v.id}(${v.nodes.length}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' ; ')})`));
  check(`axe ${label}`, r.length === 0, r.join(', '));
}

// 3.11 : application à compte. Le serveur Supabase est simulé (aucun appel réel) : session de test, lecture vide,
// envoi accepté, fichiers et temps réel factices.
const REF = 'jupdwgskmfpgrffbhctt';
export const E2E_UID = 'e2e00000-0000-4000-8000-000000000001';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const FAR = Math.floor(Date.now() / 1000) + 3600 * 24 * 365;
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: E2E_UID, aud: 'authenticated', role: 'authenticated', exp: FAR, aal: 'aal1', amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }], session_id: 'e2e' })}.c2ln`;
const USER = { id: E2E_UID, aud: 'authenticated', role: 'authenticated', email: 'e2e@example.test', app_metadata: { provider: 'email', providers: ['email'], plan: 'free' }, user_metadata: { first_name: 'Awa', full_name: 'Awa Test' }, factors: [], created_at: '2026-01-01T00:00:00Z', last_sign_in_at: '2026-12-12T08:00:00Z' };
const SESSION = { access_token: JWT, token_type: 'bearer', expires_in: 3600 * 24 * 365, expires_at: FAR, refresh_token: 'e2e-refresh', user: USER };
export const net = { lost: false }; // réponses du serveur perdues
export const pushed = [], pushSubs = [], pushGone = [];
const PUSH_KEY = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url');
export async function mockAccount(ctx, { signedIn = true, tourSeen = true } = {}) {
  let rev = 0;
  if (signedIn) await ctx.addInitScript(([k, v]) => { try { if (!localStorage.getItem(k) && !localStorage.getItem('byk-e2e-out')) localStorage.setItem(k, v); } catch { /* */ } }, [`sb-${REF}-auth-token`, JSON.stringify(SESSION)]);
  await ctx.route(/supabase\.co\//, async (route) => {
    const req = route.request(), url = req.url();
    const json = (body, status = 200, headers = {}) => route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });
    if (/\/auth\/v1\/user/.test(url)) return json(USER);
    if (/\/auth\/v1\/logout/.test(url)) return route.fulfill({ status: 204 });
    if (/\/auth\/v1\/token/.test(url)) return json({ error: 'invalid_grant', error_description: 'Invalid login credentials', code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
    if (net.lost && /rpc\/byk_pu(sh|ll)/.test(url)) return; // réponse perdue : jamais rendue
    if (/rpc\/byk_pull/.test(url)) return json(tourSeen && !req.postDataJSON().since ? [{ id: 'e2e00000-0000-4000-8000-0000000000aa', type: 'b3_settings', natural_key: 'settings:main', data: { tourSeen: true }, rev: 1, deleted: false }] : []);
    if (/rpc\/byk_push(\?|$)/.test(url)) { const { ops } = req.postDataJSON(); pushed.push(...ops); return json({ results: ops.map((o) => ({ op_id: o.op_id, object_id: o.object_id, status: 'applied', rev: ++rev })) }); }
    if (/rpc\/byk_push_subscribe/.test(url)) { pushSubs.push(req.postDataJSON()); return json(null); }
    if (/functions\/v1\/byk-notify/.test(url)) return json(req.method() === 'GET' ? { publicKey: PUSH_KEY } : { sent: 1 }, 200, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' });
    if (/rest\/v1\/push_subscriptions/.test(url)) { pushGone.push(url); return route.fulfill({ status: 204 }); }
    if (/rpc\/byk_is_admin/.test(url)) return json(false);
    if (/\/rest\/v1\/objects/.test(url)) return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '*/0' }, body: '[]' });
    if (/\/storage\/v1\//.test(url)) return json({ Key: 'ok' });
    return json({});
  });
  await ctx.routeWebSocket(/supabase\.co\/realtime/, () => { /* connexion factice, silencieuse */ });
}

export function finish() {
  server.kill();
  const ko = results.filter((r) => !r.ok);
  console.log(`\n${results.length - ko.length}/${results.length} vérifications réussies`);
  process.exit(ko.length ? 1 : 0);
}
