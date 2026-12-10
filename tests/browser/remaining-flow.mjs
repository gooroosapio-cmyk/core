// Parcours des compléments restants dans un vrai navigateur, hors ligne : collections transversales, graphe
// visuel, variables KNO04/DIS04, faits figés du bilan hebdomadaire, archive avec fichiers (export et
// relecture), règle de révision adaptative, accessibilité et petites largeurs.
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
const step = async (name, fn) => { try { const x = await fn(); ok(name, true, x ?? ''); } catch (e) { ok(name, false, String(e.message).split('\n').filter((l, i) => i === 0 || /intercepts|waiting for|resolved/.test(l)).slice(0, 4).join(' ⏎ ')); await page.screenshot({ path: `${OUT}/fail-rm-${results.length}.png`, fullPage: true }).catch(() => {}); } };

// Jeu de test synthétique [TEST], au format d'export (compte de test dédié).
const USER = '77777777-7777-4777-8777-777777777777';
const objects = [];
const at = '2026-12-01T08:00:00.000Z';
const add = (type, data, naturalKey = null) => { const id = randomUUID(); objects.push({ id, type, data: { ...data, createdAt: at }, naturalKey, deleted: false, createdAt: at, updatedAt: at, serverRev: null, pending: 0 }); return id; };
const kA = add('knowledge', { title: '[TEST] Effet de levier', definition: 'Multiplier un résultat', status: 'active', j0: '2026-12-01', aliases: [], tags: [], history: [] });
const kB = add('knowledge', { title: '[TEST] Intérêts composés', definition: 'Intérêts sur intérêts', status: 'active', j0: '2026-12-01', aliases: [], tags: [], history: [] });
const src1 = add('source', { title: '[TEST] Livre de finance', kind: 'book', history: [] });
const act = add('action', { title: '[TEST] Plan écrit', status: 'done', completedAt: '2026-12-01T10:00:00.000Z', history: [] });
add('relation', { kind: 'EXPLIQUE', fromId: kA, fromType: 'knowledge', toId: kB, toType: 'knowledge', origin: 'user', status: 'validated' });
add('relation', { kind: 'A_POUR_SOURCE', fromId: kB, fromType: 'knowledge', toId: src1, toType: 'source', origin: 'user', status: 'validated' });
add('review_log', { conceptId: kA, date: '2026-12-02', offset: 1, caughtUp: [], consolidation: false, result: 'correct', helpUsed: false });
const rt = add('routine', { title: '[TEST] Lecture', pillar: 'knowledge', status: 'active', start: '2026-12-04', versions: [{ from: '2026-12-04', cadence: { kind: 'daily' } }], levels: { binary: true }, pauses: [], history: [] });
for (const d of ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']) add('occurrence', { routineId: rt, slotKey: `v0|D:${d}#1`, date: d, slot: 1, status: 'done' });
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
await page.evaluate((id) => localStorage.setItem('byk-last-user', JSON.stringify({ id, email: 'restants-test@exemple.local' })), USER);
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

await step('Collections : arborescence, un objet dans deux collections, retrait sans suppression', async () => {
  await page.goto(BASE + '/cortex');
  await page.click('main a:has-text("Collections")');
  await page.waitForSelector('h1:has-text("Collections")');
  await page.fill('form[aria-label="Nouvelle collection"] label:has-text("Nom") input', '[TEST] Finance');
  await page.click('button:has-text("Créer la collection")');
  await page.waitForSelector('h2:has-text("[TEST] Finance")');
  await page.click('button:has-text("‹ Collections")');
  await page.fill('form[aria-label="Nouvelle collection"] label:has-text("Nom") input', '[TEST] Levier');
  await page.selectOption('form[aria-label="Nouvelle collection"] select', { label: '[TEST] Finance' });
  await page.click('button:has-text("Créer la collection")');
  await page.waitForSelector('text=Dans');
  await page.click('button:has-text("‹ Collections")');
  await page.waitForSelector('ul[aria-label="Arborescence des collections"] :text("↳ [TEST] Levier")');
  await page.goto(BASE + `/cortex?c=${kA}`);
  let n = 0;
  for (const name of ['[TEST] Finance', '· [TEST] Levier']) {
    await page.selectOption('section[aria-label="Collections"] select', { label: name });
    await page.click('section[aria-label="Collections"] button:has-text("Ajouter")');
    await page.waitForSelector(`section[aria-label="Collections"] h3:has-text("Collections (${++n})")`);
  }
  await page.waitForSelector('section[aria-label="Collections"] h3:has-text("Collections (2)")');
  await page.click('section[aria-label="Collections"] button[aria-label="Retirer de la collection [TEST] Levier"]');
  await page.waitForSelector('section[aria-label="Collections"] h3:has-text("Collections (1)")');
  await page.click('section[aria-label="Collections"] a:has-text("[TEST] Finance")');
  await page.waitForSelector('main a:has-text("[TEST] Effet de levier")');
  await page.goto(BASE + `/cortex?c=${kA}`);
  await page.waitForSelector('main h2:has-text("[TEST] Effet de levier")');
});

await step('Boucle refusée : une collection ne peut pas devenir l’enfant de sa sous-collection', async () => {
  await page.goto(BASE + '/collections');
  await page.click('ul[aria-label="Arborescence des collections"] button:has-text("[TEST] Finance")');
  await page.click('main button:has-text("Modifier")');
  const opts = await page.locator('form[aria-label="Modifier la collection"] select option').allInnerTexts();
  if (opts.some((o) => o.includes('Levier') || o.includes('Finance'))) throw new Error(`options : ${opts.join('|')}`);
});

await step('Graphe : voisinage visuel, recentrer en touchant un nœud, retour, extension à 2 niveaux', async () => {
  await page.goto(BASE + `/graphe?id=${kA}`);
  await page.waitForSelector('svg.byk-graph');
  const n1 = await page.locator('svg.byk-graph g.byk-graph__node').count();
  if (n1 !== 2) throw new Error(`${n1} nœuds au niveau 1`);
  await page.click('button:has-text("Étendre (2 niveaux)")');
  await page.waitForFunction(() => document.querySelectorAll('svg.byk-graph g.byk-graph__node').length === 3);
  await page.locator('svg.byk-graph g[aria-label="Centrer sur [TEST] Intérêts composés"]').click();
  await page.waitForSelector('main h2:has-text("[TEST] Intérêts composés")');
  await page.goBack();
  await page.waitForSelector('main h2:has-text("[TEST] Effet de levier")');
  await page.locator('svg.byk-graph g[aria-label="Centrer sur [TEST] Intérêts composés"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('main h2:has-text("[TEST] Intérêts composés")');
  await page.waitForSelector('details:has-text("Relations en liste") :text("[TEST] Livre de finance")');
});

await step('Variables KNO04 et DIS04 : activation volontaire, distribution et séries par routine', async () => {
  await page.goto(BASE + '/prisme?onglet=variables');
  for (const code of ['KNO04', 'DIS04']) {
    await page.click(`label:has-text("${code}") input`);
    await page.waitForSelector(`label:has-text("${code}") input:checked`);
  }
  await page.goto(BASE + '/prisme');
  await page.click('button:has-text("Concepts par niveau démontré")');
  await page.waitForSelector('text=Distribution actuelle (2 concept(s))');
  await page.click('button:has-text("‹ Observatoire")');
  await page.click('button:has-text("Série active et record")');
  await page.waitForSelector('text=[TEST] Lecture : 4 en cours, record 4');
});

await step('Bilan hebdomadaire : faits figés à la validation', async () => {
  await page.goto(BASE + '/prisme?onglet=bilans');
  await page.waitForSelector('form[aria-label="Bilan de la semaine"] :text("Plan écrit")');
  await page.click('form[aria-label="Bilan de la semaine"] button:has-text("Valider le bilan")');
  await page.waitForSelector('text=Bilan validé (faits figés)');
  await page.waitForSelector('text=Faits figés à la validation');
  await page.waitForSelector('text=Le recalcul actuel donne les mêmes faits.');
});

let zipBytes;
await step('Archive avec fichiers : export ZIP contenant export.json et le fichier joint', async () => {
  await page.goto(BASE + `/actions?id=${act}`);
  await page.locator('section[aria-label="Liens"] input[type=file]').setInputFiles({ name: 'preuve.txt', mimeType: 'text/plain', buffer: Buffer.from('[TEST] contenu de la preuve') });
  await page.waitForSelector('text=preuve.txt');
  await page.goto(BASE + '/sauvegarde');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Archive avec fichiers")')]);
  zipBytes = readFileSync(await dl.path());
  if (zipBytes[0] !== 0x50 || zipBytes[1] !== 0x4b) throw new Error('pas un ZIP');
  const s = zipBytes.toString('latin1');
  if (!s.includes('export.json') || !s.includes('[TEST] contenu de la preuve')) throw new Error('contenu absent');
  await page.waitForSelector('text=Archive créée : 1 fichier(s) inclus');
});
await step('Archive relue : objets identiques, fichier reconnu (rien à réécrire)', async () => {
  await page.locator('input[type=file]').first().setInputFiles({ name: 'archive.zip', mimeType: 'application/zip', buffer: zipBytes });
  await page.waitForSelector('text=archive, 1 fichier(s) joint(s)');
  await page.waitForSelector('dd:has-text("Empreinte vérifiée")');
  await page.waitForSelector('button:has-text("Rien à importer")');
});

await step('Règle de révision adaptative : désactivée par défaut, activation versionnée', async () => {
  await page.goto(BASE + '/cortex?onglet=revisions');
  await page.click('summary:has-text("Règle de révision : fixe")');
  await page.click('button:has-text("Activer la règle adaptative")');
  await page.waitForSelector('text=Règle adaptative enregistrée');
  await page.waitForSelector('summary:has-text("adaptative (v1")');
  await page.click('button:has-text("Revenir à la règle fixe")');
  await page.waitForSelector('summary:has-text("Règle de révision : fixe")');
});

const a11y = [];
for (const path of ['/collections', `/graphe?id=${kA}`, '/sauvegarde', '/cortex?onglet=revisions', '/prisme?onglet=bilans']) {
  await page.goto(BASE + path);
  await page.waitForSelector('main h1');
  await page.addScriptTag({ content: AXE });
  const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.filter((x) => ['serious', 'critical'].includes(x.impact)).map((x) => x.id));
  a11y.push(...v.map((x) => `${path}:${x}`));
}
ok('Accessibilité axe-core : 0 violation grave sur les nouveaux écrans', a11y.length === 0, a11y.join(' | '));

await step('Largeurs 360 et 412 px : pas de débordement (collections, graphe, sauvegarde)', async () => {
  for (const w of [360, 412]) {
    await page.setViewportSize({ width: w, height: 800 });
    for (const path of ['/collections', `/graphe?id=${kA}`, '/sauvegarde']) {
      await page.goto(BASE + path); await page.waitForSelector('main h1');
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error(`${path} à ${w}px`);
    }
  }
  await page.goto(BASE + `/graphe?id=${kA}&niveau=2`); await page.waitForSelector('svg.byk-graph');
  await page.screenshot({ path: `${OUT}/graphe-412.png`, fullPage: true });
});
ok('Aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
await browser.close();
for (const r of results) console.log(`${r.pass ? 'RÉUSSI' : 'ÉCHOUÉ'}  ${r.name}${r.extra ? ' — ' + r.extra : ''}`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
