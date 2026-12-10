// Parcours P2 dans un vrai navigateur, hors ligne : recherche par proximité (SCAN), connexions suggérées sur une fiche
// (aucun lien sans validation, relier, écarter), connexions à examiner (Graphe), accessibilité et petites largeurs.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const { chromium } = pw;
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const BASE = process.env.BASE ?? 'http://localhost:4173';
const OUT = process.env.OUT ?? '.';
const results = [];
const ok = (name, cond, extra = '') => results.push({ name, pass: !!cond, extra });
let page;
const step = async (name, fn) => { try { const x = await fn(); ok(name, true, x ?? ''); } catch (e) { ok(name, false, String(e.message).split('\n').filter((l, i) => i === 0 || /intercepts|waiting for|resolved/.test(l)).slice(0, 4).join(' ⏎ ')); await page.screenshot({ path: `${OUT}/fail-p2-${results.length}.png`, fullPage: true }).catch(() => {}); } };

// Jeu de test synthétique [TEST] (compte de test dédié).
const USER = '99999999-9999-4999-8999-999999999999';
const objects = [];
const at = '2026-12-01T08:00:00.000Z';
const add = (type, data) => { const id = randomUUID(); objects.push({ id, type, data: { ...data, createdAt: at }, naturalKey: null, deleted: false, createdAt: at, updatedAt: at, serverRev: null, pending: 0 }); return id; };
const kA = add('knowledge', { title: '[TEST] Organisation du temps', definition: 'Planifier la semaine et organiser ses priorités', status: 'active', aliases: [], tags: [], history: [] });
add('knowledge', { title: '[TEST] Planification hebdomadaire', definition: 'Organiser les priorités de la semaine le dimanche', status: 'active', aliases: [], tags: [], history: [] });
add('thought', { text: '[TEST] Mieux organiser mes journées : planification des priorités du matin', status: 'inbox' });
for (const t of ['Recettes de cuisine du dimanche soir', 'Intérêts composés et capitalisation', 'Musculation : pompes et tractions', 'Lecture du soir et roman policier', 'Vocabulaire anglais des affaires'])
  add('knowledge', { title: `[TEST] ${t}`, definition: t, status: 'active', aliases: [], tags: [], history: [] });
const payload = { objects, pendingOps: [], conflicts: [] };
const fixture = { format: 'byakugan-export', version: 1, schema: 1, app: 'fixture', exportedAt: '2026-12-08T08:00:00.000Z', ownerId: USER, timezone: 'Africa/Abidjan', partial: false, attachments: { count: 0 }, counts: {}, sha256: createHash('sha256').update(JSON.stringify(payload)).digest('hex'), ...payload };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
await page.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
await page.goto(BASE);
await page.waitForSelector('text=Se connecter');
await page.evaluate(() => navigator.serviceWorker.ready);
await page.evaluate((id) => localStorage.setItem('byk-last-user', JSON.stringify({ id, email: 'p2-test@exemple.local' })), USER);
await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('h1:has-text("FOCUS")');

await step('Préparation : import du jeu [TEST]', async () => {
  await page.goto(BASE + '/sauvegarde');
  await page.locator('input[type=file]').first().setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture)) });
  await page.waitForSelector('dd:has-text("Empreinte vérifiée")');
  await page.click('button:has-text("Importer")');
  await page.waitForSelector('text=Import terminé');
});

await step('SCAN : la recherche exacte ne trouve pas une autre forme du mot, la recherche par proximité la trouve et explique', async () => {
  await page.goto(BASE + '/scan?q=' + encodeURIComponent('organisations priorite'));
  await page.waitForSelector('main h1');
  await page.waitForSelector('text=Aucun résultat pour');
  await page.click('label:has-text("Par proximité")');
  await page.waitForSelector('text=classés par proximité de vocabulaire');
  await page.waitForSelector('.byk-item:has-text("[TEST] Organisation du temps") >> text=Proximité');
  if (await page.locator('.byk-item:has-text("Recettes de cuisine")').count()) throw new Error('résultat hors sujet');
});

await step('Fiche : connexions suggérées, aucun lien créé sans validation, relier puis écarter', async () => {
  await page.goto(BASE + `/cortex?c=${kA}`);
  await page.waitForSelector('h3:has-text("Liens (0)")');
  await page.click('summary:has-text("Connexions suggérées")');
  await page.waitForSelector('[aria-label="Connexions suggérées"] >> text=mots communs');
  const n = await page.locator('[aria-label="Connexions suggérées"] li').count();
  if (n < 2) throw new Error(`${n} suggestion(s)`);
  if (await page.locator('[aria-label="Connexions suggérées"] li:has-text("Musculation")').count()) throw new Error('suggestion hors sujet');
  await page.waitForSelector('h3:has-text("Liens (0)")');
  await page.click('[aria-label="Connexions suggérées"] button[aria-label="Relier à [TEST] Planification hebdomadaire"]');
  await page.waitForSelector('h3:has-text("Liens (1)")');
  await page.click('[aria-label="Connexions suggérées"] button[aria-label^="Écarter"]');
  await page.waitForSelector('text=Suggestion écartée');
  await page.waitForSelector('[aria-label="Connexions suggérées"] >> text=Aucune suggestion');
  await page.click('button:has-text("Proposer de nouveau les suggestions écartées")');
  await page.waitForSelector('[aria-label="Connexions suggérées"] button[aria-label^="Écarter"]');
  await page.click('[aria-label="Connexions suggérées"] button[aria-label^="Écarter"]');
  await page.waitForSelector('[aria-label="Connexions suggérées"] >> text=Aucune suggestion');
});

await step('Graphe : connexions à examiner (paire déjà reliée absente)', async () => {
  await page.goto(BASE + '/graphe');
  await page.click('button:has-text("Chercher des connexions")');
  const sec = page.locator('section[aria-labelledby="tr-h"]');
  await sec.locator('button:has-text("Relier (associé à)")').first().waitFor();
  const rows = await sec.locator('li').allInnerTexts();
  if (rows.some((t) => t.includes('Organisation du temps') && t.includes('Planification hebdomadaire'))) throw new Error('paire déjà reliée proposée');
  const before = await sec.locator('button:has-text("Écarter")').count();
  await sec.locator('button:has-text("Écarter")').first().click();
  await page.waitForTimeout(400);
  const after = await sec.locator('button:has-text("Écarter")').count();
  if (after !== before - 1) throw new Error(`écarter : ${before} → ${after}`);
});

const a11y = [];
for (const path of ['/scan?mode=proche&q=organiser', `/cortex?c=${kA}`, '/graphe']) {
  await page.goto(BASE + path);
  await page.waitForSelector('main h1');
  if (path.startsWith('/cortex')) await page.click('summary:has-text("Connexions suggérées")');
  await page.waitForTimeout(200);
  await page.addScriptTag({ content: AXE });
  const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.filter((x) => ['serious', 'critical'].includes(x.impact)).map((x) => `${x.id}(${x.nodes.length})`));
  a11y.push(...v.map((x) => `${path}:${x}`));
}
ok('Accessibilité axe-core : 0 violation grave sur les écrans P2', a11y.length === 0, a11y.join(' | '));

await step('Largeurs 360 et 412 px : pas de débordement', async () => {
  for (const w of [360, 412]) {
    await page.setViewportSize({ width: w, height: 800 });
    for (const path of ['/scan?mode=proche&q=organiser', `/cortex?c=${kA}`]) {
      await page.goto(BASE + path); await page.waitForSelector('main h1'); await page.waitForTimeout(150);
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error(`${path} à ${w}px`);
    }
  }
});
ok('Aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
await browser.close();
for (const r of results) console.log(`${r.pass ? 'RÉUSSI' : 'ÉCHOUÉ'}  ${r.name}${r.extra ? ' — ' + r.extra : ''}`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
