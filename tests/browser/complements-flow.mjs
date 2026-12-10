// Parcours des compléments dans un vrai navigateur, hors ligne : cycle de 90 jours et bilan, preuve-fichier
// à la clôture (PIL-06), favoris, tri par lot du SAS, glisser-déposer FORGE, séance Body comptée dans PULSE,
// désactivation d'une catégorie NEXUS (T50), notifications refusées (T24), logo du pack, accessibilité.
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
const step = async (name, fn) => { try { const x = await fn(); ok(name, true, x ?? ''); } catch (e) { ok(name, false, String(e.message).split('\n')[0]); await page.screenshot({ path: `${OUT}/fail-cp-${results.length}.png`, fullPage: true }).catch(() => {}); } };

// Jeu de test synthétique [TEST], au format d'export (compte de test dédié).
const USER = '66666666-6666-4666-8666-666666666666';
const objects = [];
const at = '2026-12-01T08:00:00.000Z';
const add = (type, data, naturalKey = null) => { const id = randomUUID(); objects.push({ id, type, data: { ...data, createdAt: at }, naturalKey, deleted: false, createdAt: at, updatedAt: at, serverRev: null, pending: 0 }); return id; };
const goal = add('goal', { title: '[TEST] Trois prototypes', status: 'active', targetType: 'count', baseline: 0, target: 3, dueDate: '2027-03-01', history: [] });
add('action', { title: '[TEST] Livrer la maquette', status: 'todo', proofRequired: true, expectedProof: 'capture', impact: 'high', history: [] });
add('routine', { title: '[TEST] Sport', pillar: 'body', status: 'active', start: '2026-12-01', versions: [{ from: '2026-12-01', cadence: { kind: 'daily' } }], levels: { binary: true }, pauses: [], essential: true, history: [] });
add('knowledge', { title: '[TEST] Effet de levier', definition: 'Multiplier un résultat', domain: 'Finance', status: 'active', aliases: [], tags: [], history: [] });
for (let i = 1; i <= 4; i++) add('thought', { text: `[TEST] Pensée à trier ${i}`, status: 'inbox' });
const idea = (t, order) => add('thought', { text: t, title: t, status: 'explore', order });
idea('[TEST] Idée A', 10); idea('[TEST] Idée B', 20); idea('[TEST] Idée C', 30);
add('core_exchange', { direction: 'out', packageId: 'pk1', kind: 'monthly', included: ['actions', 'finance'], generatedAt: '2026-12-02T10:00:00.000Z' });
const payload = { objects, pendingOps: [], conflicts: [] };
const fixture = { format: 'byakugan-export', version: 1, schema: 1, app: 'fixture', exportedAt: '2026-12-08T08:00:00.000Z', ownerId: USER, timezone: 'Africa/Abidjan', partial: false, attachments: { count: 0 }, counts: {}, sha256: createHash('sha256').update(JSON.stringify(payload)).digest('hex'), ...payload };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
// T24 : permission de notification refusée par l'utilisateur.
await ctx.addInitScript(() => { try { Object.defineProperty(Notification, 'permission', { get: () => 'denied' }); Notification.requestPermission = async () => 'denied'; } catch { /* navigateur sans Notification */ } });
page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
await page.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
await page.goto(BASE);
await page.waitForSelector('text=Se connecter');
await page.evaluate(() => navigator.serviceWorker.ready);
await page.evaluate((id) => localStorage.setItem('byk-last-user', JSON.stringify({ id, email: 'complements-test@exemple.local' })), USER);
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

await step('Logo du pack dans l’en-tête et icône d’application', async () => {
  await page.goto(BASE + '/');
  await page.waitForSelector('.byk-brand__mark', { state: 'attached' });
  const r = await page.evaluate(async () => (await fetch('/brand/logo-mark.svg')).status);
  if (r !== 200) throw new Error(`logo-mark.svg ${r}`);
});

await step('Cycle : brouillon sans date imposée, démarrage refusé sans date ni intention', async () => {
  await page.goto(BASE + '/horizon');
  await page.click('a:has-text("Cycles de 90 jours")');
  await page.waitForSelector('h1:has-text("Cycles de 90 jours")');
  await page.fill('main label:has-text("Nom") input', '[TEST] Cycle 1');
  if (await page.inputValue('main input[type=date]') !== '') throw new Error('date de départ préremplie');
  await page.click('button:has-text("Créer en brouillon")');
  await page.waitForSelector('text=Choisis la date de départ.');
  if (!(await page.isDisabled('button:has-text("Démarrer le cycle")'))) throw new Error('démarrage possible sans date');
});
await step('Cycle : date, intention, phase modifiée, objectif associé, démarrage', async () => {
  await page.click('button:has-text("Modifier")');
  await page.fill('main label:has-text("Intention") textarea', 'Construire les bases');
  await page.fill('main input[type=date]', '2026-12-01');
  await page.fill('input[aria-label="Dernier jour de la phase 1"]', '10');
  await page.click('button:has-text("Enregistrer")');
  await page.waitForSelector('text=J11–J30');
  await page.selectOption('main label:has-text("Associer un objectif") select', { label: '[TEST] Trois prototypes' });
  await page.click('main button:has-text("Associer")');
  await page.waitForSelector('main a:has-text("[TEST] Trois prototypes")');
  await page.click('button:has-text("Démarrer le cycle")');
  await page.waitForSelector('text=Jour 8 sur 90');
  await page.waitForSelector('li[aria-current="step"]:has-text("Calibration")');
});
await step('FOCUS présente le cycle (jour et phase)', async () => {
  await page.goto(BASE + '/');
  await page.waitForSelector('main a:has-text("[TEST] Cycle 1")');
  await page.waitForSelector('text=jour 8/90');
});
await step('Bilan de cycle : faits calculés, décision consignée sans modifier l’objectif', async () => {
  await page.goto(BASE + '/cycle');
  await page.click('button:has-text("[TEST] Cycle 1")');
  await page.waitForSelector('form[aria-label="Bilan de cycle"]');
  await page.selectOption('form[aria-label="Bilan de cycle"] select', 'suspend');
  await page.fill('form[aria-label="Bilan de cycle"] label:has-text("Progrès constatés") textarea', 'Premier prototype en cours');
  await page.click('form[aria-label="Bilan de cycle"] button:has-text("Valider le bilan")');
  await page.waitForSelector('text=faits figés');
  await page.goto(BASE + '/horizon');
  await page.click('button:has-text("[TEST] Trois prototypes")');
  await page.waitForSelector('aside :text("Actif")');
  await page.waitForSelector('aside a:has-text("voir le cycle")');
});
await step('ENGRAM : démarrage du cycle (E74)', async () => {
  await page.goto(BASE + '/engram');
  await page.waitForSelector('text=Cycle démarré : [TEST] Cycle 1');
});

await step('PIL-06 : preuve exigée satisfaite par un fichier, visible dans les pièces jointes de l’action', async () => {
  await page.goto(BASE + '/plongee');
  await page.click('button:has-text("[TEST] Livrer la maquette")');
  await page.waitForSelector('.byk-clock');
  await page.click('button:has-text("Terminer")');
  await page.check('input[name=outcome] >> nth=0');
  await page.locator('main input[type=file]').setInputFiles({ name: 'maquette.png', mimeType: 'image/png', buffer: Buffer.from('png de test') });
  await page.click('button:has-text("Enregistrer le résultat")');
  await page.waitForSelector('h1:has-text("Clôture")', { state: 'detached' }).catch(async () => { throw new Error(`clôture : ${await page.locator('.byk-error').innerText().catch(() => '?')}`); });
  await page.goto(BASE + '/actions?filtre=done');
  await page.click('text=[TEST] Livrer la maquette');
  await page.waitForSelector('aside :text("maquette.png")');
  await page.waitForSelector('aside :text("Preuve de clôture")');
});

await step('Favoris : marquer un concept, filtre CORTEX et SCAN', async () => {
  await page.goto(BASE + '/cortex');
  await page.click('button:has-text("[TEST] Effet de levier")');
  await page.click('button[aria-label="Ajouter ce concept aux favoris"]');
  await page.waitForSelector('button[aria-pressed="true"]:has-text("Favori")');
  await page.check('main label:has-text("Favoris seulement") input');
  await page.waitForSelector('li:has-text("★")');
  await page.goto(BASE + '/scan?favoris=1');
  await page.waitForSelector('main a:has-text("[TEST] Effet de levier"), main :text("[TEST] Effet de levier")');
});

await step('SAS : tri par lot (3 pensées classées, texte original intact)', async () => {
  await page.goto(BASE + '/sas');
  await page.click('button:has-text("Trier par lot")');
  for (const i of [1, 2, 3]) await page.check(`label:has-text("[TEST] Pensée à trier ${i}") input`);
  await page.waitForSelector('text=3 sélectionnée(s)');
  await page.selectOption('select:near(:text("Classer en"))', 'deferred');
  await page.click('button:has-text("Appliquer")');
  await page.waitForSelector('text=3 pensée(s) classée(s) « Différé »');
  await page.waitForSelector('text=1 pensée(s)');
  await page.goto(BASE + '/sas?vue=sorted');
  await page.waitForSelector('text=[TEST] Pensée à trier 2');
});

await step('FORGE : glisser une carte vers une autre colonne puis la remonter au clavier', async () => {
  await page.goto(BASE + '/forge');
  await page.locator('li[draggable="true"]:has-text("[TEST] Idée C")').dragTo(page.locator('section.byk-board__col[aria-label="À agir"]'));
  await page.waitForSelector('text=déplacée dans À agir');
  await page.waitForSelector('section[aria-label="À agir"] :text("[TEST] Idée C")');
  await page.locator('li[draggable="true"]:has-text("[TEST] Idée B")').dragTo(page.locator('li[draggable="true"]:has-text("[TEST] Idée A")'));
  await page.waitForFunction(() => [...document.querySelectorAll('section[aria-label="À explorer"] li .byk-clamp')].map((e) => e.textContent).join('|') === '[TEST] Idée B|[TEST] Idée A', null, { timeout: 5000 })
    .catch(async () => { throw new Error(`ordre : ${(await page.locator('section[aria-label="À explorer"] li .byk-clamp').allInnerTexts()).join('|')}`); });
  await page.click('section[aria-label="À explorer"] button:has-text("[TEST] Idée A")');
  await page.click('aside button:has-text("Monter")');
  await page.waitForSelector('aside :text("position 1/2")');
});

await step('Body : séance liée comptée comme occurrence de la routine (PULSE)', async () => {
  await page.goto(BASE + '/prisme?onglet=body');
  await page.selectOption('main label:has-text("Routine liée") select', { label: '[TEST] Sport' });
  await page.fill('main label:has-text("Type") input', 'Course');
  await page.fill('main label:has-text("Durée (min)") input', '30');
  await page.click('main button:has-text("Enregistrer la séance")');
  await page.waitForSelector('text=Séance comptée pour « [TEST] Sport »');
  await page.goto(BASE + '/pulse');
  await page.waitForSelector('text=[TEST] Sport');
});

await step('T50 : catégorie désactivée → exclue, ancien export signalé', async () => {
  await page.goto(BASE + '/nexus');
  await page.click('summary:has-text("Accès de CORE par catégorie")');
  await page.click('label:has-text("Désactiver : Finance détaillée") input');
  await page.waitForSelector('text=1 contexte(s) déjà exporté(s) la contenaient');
  await page.waitForSelector('label:has-text("Finance détaillée (accès désactivé)") input:disabled');
});

await step('T24 : notifications refusées → état honnête, fonctions essentielles intactes', async () => {
  await page.goto(BASE + '/reglages');
  await page.waitForSelector('dd:has-text("Refusée")');
  if (!(await page.isDisabled('button:has-text("Activer sur cet appareil")'))) throw new Error('activation proposée malgré le refus');
  await page.goto(BASE + '/');
  await page.waitForSelector('main :text("[TEST] Sport")');
});

const a11y = [];
await page.addScriptTag({ content: AXE }).catch(() => {});
for (const path of ['/cycle', '/sas', '/forge', '/nexus', '/cortex']) {
  await page.goto(BASE + path);
  await page.waitForSelector('main h1');
  await page.addScriptTag({ content: AXE });
  const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.filter((x) => ['serious', 'critical'].includes(x.impact)).map((x) => x.id));
  a11y.push(...v.map((x) => `${path}:${x}`));
}
ok('Accessibilité axe-core : 0 violation grave sur les nouveaux écrans', a11y.length === 0, a11y.join(' | '));

await step('Largeurs 360 et 412 px : pas de débordement (cycle, SAS par lot, FORGE)', async () => {
  for (const w of [360, 412]) {
    await page.setViewportSize({ width: w, height: 800 });
    for (const path of ['/cycle', '/sas', '/forge']) {
      await page.goto(BASE + path); await page.waitForSelector('main h1');
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error(`${path} à ${w}px`);
    }
  }
  await page.goto(BASE + '/cycle'); await page.click('button:has-text("[TEST] Cycle 1")');
  await page.screenshot({ path: `${OUT}/cycle-412.png`, fullPage: true });
});
ok('Aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
await browser.close();
for (const r of results) console.log(`${r.pass ? 'RÉUSSI' : 'ÉCHOUÉ'}  ${r.name}${r.extra ? ' — ' + r.extra : ''}`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
