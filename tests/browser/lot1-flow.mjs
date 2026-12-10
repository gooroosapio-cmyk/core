// Parcours Lot 1 dans un vrai navigateur, hors ligne : action → mission FOCUS → PLONGÉE (pause, reprise,
// fermeture de page, reprise du minuteur) → clôture « complet » → bilan → SCAN → conversion SAS.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const { chromium } = pw;
const BASE = process.env.BASE ?? 'http://localhost:4173';
const OUT = process.env.OUT ?? '.';
const results = [];
const ok = (name, cond, extra = '') => results.push({ name, pass: !!cond, extra });
const step = async (name, fn) => { try { await fn(); ok(name, true); } catch (e) { ok(name, false, String(e.message).split('\n')[0]); } };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
let page = await ctx.newPage();
const errors = [];
const watch = (p) => p.on('pageerror', (e) => errors.push(e.message));
watch(page);

await page.goto(BASE);
await page.waitForSelector('text=Se connecter');
await page.evaluate(() => navigator.serviceWorker.ready);
await page.evaluate(() => localStorage.setItem('byk-last-user', JSON.stringify({ id: '33333333-3333-3333-3333-333333333333', email: 'lot1@exemple.local' })));
await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('h1:has-text("FOCUS")');

await step('Premier démarrage : bienvenue sans donnée inventée, « Passer »', async () => {
  await page.click('text=Bienvenue');
  await page.click('button:has-text("Passer")');
  await page.waitForSelector('text=Bienvenue', { state: 'detached' });
});
await step('Mission vide honnête', () => page.waitForSelector('text=Aucune action ouverte et disponible'));

await step('Création d’une action (titre seul obligatoire)', async () => {
  await page.goto(BASE + '/actions?nouvelle=1');
  await page.fill('input[placeholder="Verbe + résultat"]', 'Rédiger le plan du chapitre 2');
  await page.click('button:has-text("Créer l\'action")');
  await page.waitForSelector('aside[aria-label="Détail de l\'action"]');
});
await step('Création refusée sans titre', async () => {
  await page.goto(BASE + '/actions?nouvelle=1');
  await page.click('button:has-text("Créer l\'action")');
  await page.waitForSelector('[aria-invalid="true"]');
});

await step('FOCUS propose l’action comme mission', async () => {
  await page.goto(BASE + '/');
  await page.waitForSelector('.byk-card--accent :text("Rédiger le plan du chapitre 2")');
});
await step('Disponibilité 10 min filtre les durées', async () => {
  await page.click('.byk-chip:has-text("10 min")');
  await page.waitForSelector('.byk-chip[aria-pressed="true"]:has-text("10 min")');
  const labels = await page.locator('.byk-card--accent .byk-btn--primary').allInnerTexts();
  if (labels.some((l) => /20|25/.test(l))) throw new Error(labels.join(','));
});
await step('Épingler la mission', async () => {
  await page.click('button:has-text("Épingler")');
  await page.waitForSelector('text=Épinglée');
});
await page.screenshot({ path: `${OUT}/focus-412.png`, fullPage: true });

await step('Démarrer une PLONGÉE depuis FOCUS', async () => {
  await page.click('.byk-card--accent .byk-btn--primary:has-text("10 min")');
  await page.waitForURL('**/plongee');
  await page.waitForSelector('.byk-clock');
});
await page.waitForTimeout(2200);
await step('Pause puis reprise', async () => {
  await page.click('button:has-text("Pause")');
  await page.waitForSelector('text=En pause');
  const t1 = await page.innerText('.byk-clock');
  await page.waitForTimeout(1500);
  if ((await page.innerText('.byk-clock')) !== t1) throw new Error('le minuteur avance en pause');
  await page.click('button:has-text("Reprendre")');
  await page.waitForSelector('text=En cours');
});
await step('Minuteur reprenable après fermeture de la page', async () => {
  await page.close();
  page = await ctx.newPage(); watch(page);
  await page.goto(BASE + '/plongee');
  await page.waitForSelector('.byk-clock');
  const t = await page.innerText('.byk-clock');
  if (/^0?0:00$/.test(t.trim())) throw new Error(`temps perdu: ${t}`);
});
await step('Capture pendant la session (ÉCLAIR)', async () => {
  await page.click('.byk-fab');
  await page.fill('dialog textarea', 'Idée annexe : ajouter une bibliographie');
  await page.click('dialog button[type="submit"]');
  await page.waitForSelector('dialog[open]', { state: 'detached' });
});
await page.screenshot({ path: `${OUT}/plongee-412.png` });

await step('Clôture : résultat obligatoire', async () => {
  await page.click('button:has-text("Terminer")');
  await page.click('button:has-text("Enregistrer le résultat")');
  await page.waitForSelector('text=Indique le résultat');
});
await step('Clôture « complet » termine l’action', async () => {
  await page.check('input[name="outcome"] >> nth=0');
  await page.fill('textarea', 'Plan en 5 parties');
  await page.click('button:has-text("Enregistrer le résultat")');
  await page.waitForSelector('text=Session enregistrée');
});
await step('PIL-07 : tri proposé des pensées capturées pendant la session', () => page.waitForSelector('text=pensée(s) capturée(s) pendant la session'));
await step('Action terminée avec historique', async () => {
  await page.goto(BASE + '/actions?filtre=done');
  await page.click('text=Rédiger le plan du chapitre 2');
  await page.waitForSelector('aside :text("Terminée")');
});
await step('Mission épinglée devenue indisponible signalée', async () => {
  await page.goto(BASE + '/');
  await page.waitForSelector('text=La mission épinglée n\'est plus disponible');
});

await step('Bilan : faits calculés et validation', async () => {
  await page.goto(BASE + '/bilan');
  await page.waitForSelector('text=Rédiger le plan du chapitre 2');
  await page.fill('main textarea >> nth=0', 'Plan terminé');
  await page.click('button:has-text("Valider le bilan")');
  await page.waitForSelector('text=Bilan validé');
  await page.reload();
  await page.waitForSelector('main textarea');
  if ((await page.inputValue('main textarea >> nth=0')) !== 'Plan terminé') throw new Error('bilan perdu');
});

await step('SCAN : recherche insensible aux accents', async () => {
  await page.goto(BASE + '/scan');
  await page.fill('input[type="search"]', 'bibliographie');
  await page.waitForSelector('.byk-item:has-text("bibliographie")');
  await page.fill('input[type="search"]', 'redige chapitre');
  await page.waitForSelector('.byk-item:has-text("Rédiger le plan")');
});
await step('SCAN : aucun résultat → retirer les filtres', async () => {
  await page.selectOption('select >> nth=0', 'journal');
  await page.waitForSelector('button:has-text("Retirer les filtres")');
  await page.click('button:has-text("Retirer les filtres")');
  await page.waitForSelector('.byk-item:has-text("Rédiger le plan")');
});

await step('SAS : convertir une pensée en action brouillon, original conservé', async () => {
  await page.goto(BASE + '/sas');
  await page.click('.byk-item:has-text("bibliographie")');
  await page.click('button:has-text("Convertir en action")');
  await page.waitForURL('**/actions?id=*');
  await page.waitForSelector('aside :text("Brouillon")');
  await page.goto(BASE + '/sas?vue=sorted');
  await page.waitForSelector('.byk-item:has-text("Idée annexe : ajouter une bibliographie")');
});
await step('Une action brouillon n’est pas proposée en mission', async () => {
  await page.goto(BASE + '/');
  await page.waitForSelector('text=Aucune action ouverte et disponible');
});

for (const w of [360, 412, 768, 900, 1280]) {
  await page.setViewportSize({ width: w, height: 900 });
  for (const path of ['/', '/actions', '/plongee', '/bilan', '/scan?q=plan', '/?vue=orbite']) {
    await page.goto(BASE + path);
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (overflow) ok(`Débordement horizontal ${path} à ${w}px`, false);
  }
  await page.goto(BASE + '/');
  await page.screenshot({ path: `${OUT}/focus-${w}.png` });
}
ok('Aucun débordement horizontal (6 écrans × 5 largeurs)', !results.some((r) => r.name.startsWith('Débordement')));
ok('Aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
await browser.close();
for (const r of results) console.log(`${r.pass ? 'RÉUSSI' : 'ÉCHOUÉ'}  ${r.name}${r.extra ? ' — ' + r.extra : ''}`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
