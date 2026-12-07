// Parcours Lot 3 dans un vrai navigateur, hors ligne : PULSE (routines, occurrences, corrections, quota, règle,
// reprise) et FORGE (pensée clarifiée, conversion en décision, consignation figée, réexamen, révision).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const { chromium } = pw;
const BASE = process.env.BASE ?? 'http://localhost:4173';
const OUT = process.env.OUT ?? '.';
const results = [];
const ok = (name, cond, extra = '') => results.push({ name, pass: !!cond, extra });
const step = async (name, fn) => { try { await fn(); ok(name, true); } catch (e) { ok(name, false, String(e.message).split('\n')[0]); await page.screenshot({ path: `${OUT}/fail-${results.length}.png`, fullPage: true }).catch(() => {}); } };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept('motif de test'));
const T0 = new Date('2026-12-07T10:00:00'); // lundi
await page.clock.setFixedTime(T0);

await page.goto(BASE);
await page.waitForSelector('text=Se connecter');
await page.evaluate(() => navigator.serviceWorker.ready);
await page.evaluate(() => localStorage.setItem('byk-last-user', JSON.stringify({ id: '77777777-7777-7777-7777-777777777777', email: 'lot3@exemple.local' })));
await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('h1:has-text("FOCUS")');
const field = (label, root = page) => root.locator('label.byk-field').filter({ has: page.locator(':scope > span', { hasText: label }) }).locator('input, textarea, select').first();
const cellCount = (sel) => page.locator(sel).count();

await step('Navigation : FORGE dans la barre du bas, SAS et PULSE dans Plus', async () => {
  await page.setViewportSize({ width: 412, height: 915 });
  await page.waitForSelector('.byk-bottom-nav a:has-text("FORGE")');
  await page.goto(BASE + '/plus');
  await page.waitForSelector('.byk-item:has-text("SAS")');
  await page.waitForSelector('.byk-item:has-text("PULSE")');
  await page.setViewportSize({ width: 1280, height: 900 });
});
await step('PULSE vide : aucune routine, aucune donnée inventée', async () => {
  await page.goto(BASE + '/pulse');
  await page.waitForSelector('text=Aucune routine active');
});
await step('Activation refusée sans titre ; routine oui/non quotidienne activée', async () => {
  await page.click('header button.byk-btn--primary:has-text("Routine")');
  await page.click('button:has-text("Activer la routine")');
  await page.waitForSelector('text=Le titre est obligatoire');
  await field('Titre').fill('Lecture du soir');
  await page.waitForSelector('text=Aperçu');
  await page.click('button:has-text("Activer la routine")');
  await page.waitForSelector('aside .byk-badge:has-text("Active")');
  await page.waitForSelector('text=Taux : non applicable');
});
await step('Semaine : seul aujourd’hui est dû, les jours suivants à venir', async () => {
  await page.goto(BASE + '/pulse');
  await page.waitForSelector('.byk-cell.is-due');
  if (await cellCount('.byk-cell.is-due') !== 1) throw new Error('nb dus');
  if (await cellCount('.byk-cell.is-upcoming') !== 6) throw new Error('nb à venir');
});
await step('Valider « Fait » puis corriger : motif exigé, historique', async () => {
  await page.click('.byk-cell.is-due');
  await page.click('aside button:has-text("Fait")');
  await page.waitForSelector('.byk-cell.is-done');
  await page.click('aside button:has-text("Confirmer manqué")');
  await page.waitForSelector('text=Indique le motif de la correction');
  await field('Motif de la correction').fill('saisie trop rapide');
  await page.click('aside button:has-text("Confirmer manqué")');
  await page.waitForSelector('.byk-cell.is-missed');
  await page.click('summary:has-text("Historique de l\'occurrence")');
  await page.waitForSelector('text=saisie trop rapide');
  await field('Motif de la correction').fill('finalement lu');
  await page.click('aside button:has-text("Fait")');
  await page.waitForSelector('.byk-cell.is-done');
});
await step('Routine à niveaux : 15 pompes = minimum (ne compte pas dans la série)', async () => {
  await page.goto(BASE + '/pulse?onglet=routines&nouvelle=1');
  await field('Titre').fill('Pompes');
  await page.check('input[name="bin"] >> nth=1');
  await field('Unité').fill('reps');
  await field('Minimum').fill('10');
  await field('Standard').fill('20');
  await field('Avancé').fill('30');
  await page.click('button:has-text("Activer la routine")');
  await page.waitForSelector('aside .byk-badge:has-text("Active")');
  await page.goto(BASE + '/pulse');
  await page.click('tr:has-text("Pompes") .byk-cell.is-due');
  await field('Quantité').fill('15');
  await page.click('aside button:has-text("Enregistrer")');
  await page.waitForSelector('tr:has-text("Pompes") .byk-cell.is-minimal');
  await page.waitForSelector('tr:has-text("Pompes") th:has-text("série 0")');
});
await step('Quota 2 fois par semaine : séances séparées, jours distincts', async () => {
  await page.goto(BASE + '/pulse?onglet=routines&nouvelle=1');
  await field('Titre').fill('Course');
  await field('Cadence').selectOption('quota');
  await field('Fois par semaine').fill('2');
  await page.click('button:has-text("Activer la routine")');
  await page.waitForSelector('aside .byk-badge:has-text("Active")');
  await page.goto(BASE + '/pulse');
  await page.click('tr:has-text("Course") .byk-cell--wide');
  await page.click('aside button:has-text("Ajouter une séance")');
  await page.waitForSelector('tr:has-text("Course") .byk-cell--wide:has-text("1/2")');
  await page.click('aside button:has-text("Ajouter une séance")');
  await page.waitForSelector('text=jours distincts exigés');
});
await step('FOCUS : routines du jour visibles, validation rapide', async () => {
  await page.goto(BASE + '/');
  await page.waitForSelector('#rout');
  await page.waitForSelector('section:has(#rout) a:has-text("Lecture du soir")');
  await page.waitForSelector('section:has(#rout) a:has-text("Course")');
});
await step('Changer la règle : effet futur uniquement (date passée refusée)', async () => {
  await page.goto(BASE + '/pulse?onglet=routines');
  await page.click('.byk-item:has-text("Lecture du soir")');
  await page.click('aside button:has-text("Changer la règle")');
  await field('Cadence', page.locator('aside form')).selectOption('weekdays');
  await field('Effective à partir du').fill('2026-12-07');
  await page.click('button:has-text("Appliquer la nouvelle règle")');
  await page.waitForSelector('aside [role=alert]:not(:empty)');
  await field('Effective à partir du').fill('2026-12-08');
  await page.click('button:has-text("Appliquer la nouvelle règle")');
  await page.waitForSelector("dt:has-text(\"Règles\")");
});
await step('Pause puis reprise conservent l’historique', async () => {
  await page.click('aside button:has-text("Mettre en pause")');
  await page.waitForSelector('aside .byk-badge:has-text("En pause")');
  await page.click('aside button:has-text("Reprendre")');
  await page.waitForSelector('aside .byk-badge:has-text("Active")');
});
await step('3 jours plus tard : jours sans donnée = inconnus, reprise proposée', async () => {
  await page.clock.setFixedTime(new Date('2026-12-10T10:00:00'));
  await page.goto(BASE + '/pulse');
  await page.waitForSelector('tr:has-text("Pompes") .byk-cell.is-unknown');
  await page.waitForSelector('text=Petit point');
  await page.click('button:has-text("Choisir mon prochain pas")');
  await field('Une action de 5 minutes').fill('Lire 2 pages');
  await page.click('section:has-text("Petit point") button:has-text("Enregistrer")');
  await page.waitForSelector('text=Ton action de 5 minutes est dans FOCUS');
  await page.screenshot({ path: `${OUT}/pulse-1280.png`, fullPage: true });
  await page.goto(BASE + '/actions');
  await page.waitForSelector('text=Lire 2 pages');
});
await step('Pensée triée puis clarifiée dans FORGE (titre, tags, collection)', async () => {
  await page.goto(BASE + '/');
  await page.click('.byk-top__capture');
  await page.fill('dialog textarea', 'Faut-il passer à une banque en ligne ?');
  await page.click('dialog button[type="submit"]');
  await page.waitForSelector('dialog[open]', { state: 'detached' });
  await page.goto(BASE + '/sas');
  await page.click('.byk-item:has-text("banque en ligne")');
  await page.click('label.byk-radio:has-text("À explorer")');
  await page.waitForSelector('.byk-listpane .byk-item:has-text("banque en ligne")', { state: 'detached' });
  await page.goto(BASE + '/sas?vue=sorted');
  await page.click('.byk-item:has-text("banque en ligne")');
  await page.click('a:has-text("Clarifier dans FORGE")');
  const aside = page.locator('aside');
  await field('Titre', aside).fill('Banque en ligne');
  await field('Tags', aside).fill('finance, frais');
  await field('Collection', aside).fill('Administratif');
  await page.click('aside button:has-text("Enregistrer")');
  await page.waitForSelector('.byk-board__col:has-text("À explorer") .byk-item:has-text("#frais")');
  await page.screenshot({ path: `${OUT}/forge-1280.png`, fullPage: true });
});
await step('Conversion en décision : consignation bloquée sans choix ni justification', async () => {
  await page.click('aside button:has-text("En décision")');
  await page.waitForSelector('aside .byk-badge:has-text("À décider")');
  if (await page.isEnabled('button:has-text("Consigner la décision")')) throw new Error('consignation possible');
  await page.click('aside button:has-text("Modifier")');
  await field('Choix retenu').fill('Rester dans ma banque');
  await field('Justification').fill('Frais équivalents');
  await page.click('button:has-text("Plus de champs")');
  await field('Date de réexamen').fill('2026-12-10');
  await page.click('aside button:has-text("Enregistrer")');
  await page.click('button:has-text("Consigner la décision")');
  await page.waitForSelector('aside .byk-badge:has-text("Consignée")');
  await page.waitForSelector('text=figé');
});
await step('Décision consignée : raisonnement non modifiable, réexamen dû dans FOCUS', async () => {
  await page.click('aside button:has-text("Modifier")');
  if (await page.locator('aside label.byk-field:has-text("Justification")').count()) throw new Error('justification éditable');
  await page.click('aside button:has-text("Annuler")');
  await page.goto(BASE + '/');
  await page.waitForSelector('#dec');
  await page.click('section:has(#dec) a:has-text("banque en ligne")');
  await page.click('aside button:has-text("Réexaminer")');
  await field('Ce qui s’est réellement passé').fill('Les frais ont augmenté');
  await field('Verdict').selectOption('invalidated');
  await page.click('button:has-text("Enregistrer le réexamen")');
  await page.waitForSelector('text=Invalidée');
  await page.waitForSelector('dd:has-text("Frais équivalents")');
});
await step('Révision : nouvelle décision liée, l’ancienne remplacée à la consignation', async () => {
  await page.click('aside button:has-text("Réviser")');
  await page.waitForSelector('text=Révise');
  await page.click('aside button:has-text("Modifier")');
  await field('Choix retenu').fill('Passer en ligne');
  await field('Justification').fill('Frais en hausse');
  await page.click('aside button:has-text("Enregistrer")');
  await page.click('button:has-text("Consigner la décision")');
  await page.click('a:has-text("la décision précédente")');
  await page.waitForSelector('aside .byk-badge:has-text("Remplacée")');
  await page.waitForSelector('dd:has-text("Frais équivalents")');
});
await step('CORTEX : domaine en texte libre, aucune liste prédéfinie', async () => {
  await page.goto(BASE + '/cortex?nouveau=concept');
  await page.waitForSelector('#ff-domain');
  if (await page.evaluate(() => document.querySelector('#ff-domain')?.tagName) !== 'INPUT') throw new Error('domaine non libre');
  if (await page.locator('option:has-text("Entrepreneuriat")').count()) throw new Error('liste prédéfinie présente');
});
for (const w of [360, 412, 768, 900, 1280]) {
  await page.setViewportSize({ width: w, height: 900 });
  for (const path of ['/pulse', '/pulse?onglet=routines', '/forge', '/forge?onglet=decisions', '/']) {
    await page.goto(BASE + path);
    await page.waitForTimeout(150);
    if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) ok(`Débordement ${path} à ${w}px`, false);
  }
}
await page.setViewportSize({ width: 412, height: 915 });
await page.goto(BASE + '/pulse');
await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/pulse-412.png`, fullPage: true });
await page.goto(BASE + '/forge');
await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/forge-412.png`, fullPage: true });
ok('Aucun débordement horizontal (5 écrans × 5 largeurs)', !results.some((r) => r.name.startsWith('Débordement')));
ok('Aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
await browser.close();
for (const r of results) console.log(`${r.pass ? 'RÉUSSI' : 'ÉCHOUÉ'}  ${r.name}${r.extra ? ' — ' + r.extra : ''}`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
