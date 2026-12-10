// Fumée navigateur : ouverture hors ligne (compte déjà connu), capture, fermeture, réouverture,
// mise en page aux largeurs de référence, absence de débordement horizontal.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const { chromium } = pw;
const BASE = process.env.BASE ?? 'http://localhost:4173';
const OUT = process.env.OUT ?? '.';
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

// 1er chargement en ligne : installation du service worker.
await page.goto(BASE);
await page.waitForSelector('text=Se connecter');
await page.evaluate(() => navigator.serviceWorker.ready);
// Compte déjà ouvert sur cet appareil (simulé) puis passage hors ligne.
await page.evaluate(() => localStorage.setItem('byk-last-user', JSON.stringify({ id: '11111111-1111-1111-1111-111111111111', email: 'test@exemple.local' })));
await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('h1:has-text("FOCUS")', { timeout: 10000 });
ok('Ouverture hors ligne après installation', true);
ok('Badge hors connexion', await page.waitForSelector('.byk-sync:has-text("Hors connexion")', { timeout: 5000 }).then(() => true, () => false));

// Capture avec brouillon conservé au rechargement
await page.click('.byk-fab');
await page.fill('textarea', 'Brouillon à ne pas perdre');
await page.waitForTimeout(500);
await page.reload();
await page.waitForSelector('h1:has-text("FOCUS")');
await page.click('.byk-fab');
ok('Brouillon conservé après fermeture', (await page.inputValue('textarea')) === 'Brouillon à ne pas perdre');
await page.click('dialog button[type="submit"]');
await page.waitForSelector('text=1 pensée à trier');
ok('Capture enregistrée localement', true);
ok('File d\'attente visible', await page.locator('.byk-sync', { hasText: '1 en attente' }).count());

// Fermeture complète (nouvelle page) puis réouverture hors ligne
await page.close();
const p2 = await ctx.newPage();
p2.on('pageerror', (e) => errors.push(e.message));
await p2.goto(BASE + '/sas');
await p2.waitForSelector('text=Brouillon à ne pas perdre');
ok('Pensée présente après réouverture hors ligne', true);

// Sélection + pliage/dépliage : l'objet sélectionné reste ouvert
await p2.click('.byk-item');
await p2.fill('.byk-detail textarea', 'Clarifiée sur l\'écran externe');
for (const w of [360, 412, 768, 900, 1280]) {
  await p2.setViewportSize({ width: w, height: 900 });
  await p2.waitForTimeout(150);
  const overflow = await p2.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  ok(`Aucun débordement horizontal à ${w}px`, !overflow);
  ok(`Détail conservé à ${w}px`, (await p2.inputValue('.byk-detail textarea')) === "Clarifiée sur l'écran externe");
  await p2.screenshot({ path: `${OUT}/sas-${w}.png` });
}
// Thème sombre sans perte
await p2.setViewportSize({ width: 900, height: 900 });
await p2.goto(BASE + '/reglages');
await p2.click('text=Sombre');
ok('Mode sombre appliqué', (await p2.evaluate(() => document.documentElement.dataset.mode)) === 'dark');
await p2.screenshot({ path: `${OUT}/reglages-dark-900.png` });
ok('Aucune erreur JavaScript', errors.length === 0, errors.join(' | '));

await browser.close();
for (const r of results) console.log(`${r.pass ? 'RÉUSSI' : 'ÉCHOUÉ'}  ${r.name}${r.extra ? ' — ' + r.extra : ''}`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
