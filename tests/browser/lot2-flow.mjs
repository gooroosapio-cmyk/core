// Parcours Lot 2 dans un vrai navigateur, hors ligne : HORIZON (objectif, activation, mesure, revue, projet, jalon)
// et CORTEX (source, concept, question, activation, liens, fusion, file de révisions vide).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const { chromium } = pw;
const BASE = process.env.BASE ?? 'http://localhost:4173';
const OUT = process.env.OUT ?? '.';
const results = [];
const ok = (name, cond, extra = '') => results.push({ name, pass: !!cond, extra });
const step = async (name, fn) => { try { await fn(); ok(name, true); } catch (e) { ok(name, false, String(e.message).split('\n')[0]); await page.screenshot({ path: `${OUT}/fail2-${results.length}.png`, fullPage: true }).catch(() => {}); } };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept('motif de test'));

await page.goto(BASE);
await page.waitForSelector('text=Se connecter');
await page.evaluate(() => navigator.serviceWorker.ready);
await page.evaluate(() => localStorage.setItem('byk-last-user', JSON.stringify({ id: '66666666-6666-6666-6666-666666666666', email: 'lot2@exemple.local' })));
await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('h1:has-text("FOCUS")');
const fieldIn = (label) => page.locator('label.byk-field').filter({ has: page.locator(':scope > span', { hasText: label }) }).locator('input, textarea, select').first();
const field = fieldIn;
const fieldReq = fieldIn;

await step('HORIZON vide : invitation adaptée', async () => {
  await page.goto(BASE + '/horizon');
  await page.waitForSelector('text=Commence par un objectif');
});
await step('Objectif brouillon avec champs partiels', async () => {
  await page.click('button:has-text("Objectif")');
  await fieldReq('Titre précis').fill('Réduire le scrolling');
  await page.click('button:has-text("Enregistrer le brouillon")');
  await page.waitForSelector('.byk-badge:has-text("Brouillon")');
  await page.waitForSelector('text=Non mesurable');
});
await step('Activation bloquée tant qu’il manque critère et première action', async () => {
  await page.waitForSelector('text=Pour activer, il manque');
  if (await page.isEnabled('button:has-text("Activer l\'objectif")')) throw new Error('activation possible');
});
await step('Compléter la cible : réduction 180 → 60 min', async () => {
  await page.click('summary:has-text("Plus d\'options")');
  await page.click('aside button:has-text("Modifier")');
  await field('Type de cible').selectOption('reduction');
  await fieldReq('Situation de départ').fill('180');
  await fieldReq('Cible (valeur').fill('60');
  await field('Unité').fill('min');
  await page.click('button:has-text("Plus de champs")');
  await fieldReq('Plan de préparation').fill('Mesurer une semaine');
  await page.click('aside button:has-text("Enregistrer")');
  await page.click('button:has-text("Activer l\'objectif")');
  await page.waitForSelector('.byk-badge:has-text("Actif")');
});
await step('T07 dans l’écran : mesure 120 → 50 %', async () => {
  await fieldReq('Valeur').fill('120');
  await page.click('form.byk-row button:has-text("Ajouter")');
  await page.waitForSelector('text=50 %');
});
await step('Revue : réduire la cible, historique conservé', async () => {
  await page.click('summary:has-text("Plus d\'options")');
  await page.click('aside button:has-text("Revue")');
  await page.check('input[name="rv"] >> nth=1');
  await fieldReq('Nouvelle cible').fill('90');
  await fieldReq('Raison').fill('Objectif trop ambitieux');
  await page.click('button:has-text("Valider mon choix")');
  await page.click('summary:has-text("Historique et revues")');
  await page.waitForSelector('text=avant : échéance —, cible 60');
});
await page.screenshot({ path: `${OUT}/horizon-1280.png` });
await step('Projet relié à l’objectif + action dans le projet', async () => {
  await page.click('a:has-text("Projet")');
  await fieldReq('Nom du projet').fill('Application anti-scroll');
  await page.click('button:has-text("Enregistrer le brouillon")');
  await page.waitForSelector('.byk-badge:has-text("Projet")');
  await page.click('button:has-text("Activer le projet")');
  await page.click('a:has-text("Ajouter une action")');
  await page.fill('input[placeholder="Verbe + résultat"]', 'Installer un minuteur d’écran');
  await page.click('button:has-text("Créer l\'action")');
  await page.waitForSelector('aside dt:text("Projet")');
  await page.click('aside dd a:has-text("Application anti-scroll")');
  await page.waitForSelector('.byk-column:has-text("Installer un minuteur")');
});
await step('Jalon : validation refusée sans preuve, acceptée avec', async () => {
  await page.click('a:has-text("Jalon")');
  await fieldReq('Résultat attendu').fill('Prototype testé');
  await page.check('text=Preuve exigée pour valider');
  await page.click('aside button:has-text("Enregistrer")');
  await page.click('button:has-text("Valider le jalon")');
  await page.waitForSelector('text=Ce jalon exige une preuve');
  await fieldReq('Preuve').fill('Vidéo de test');
  await page.click('button:has-text("Valider le jalon")');
  await page.waitForSelector('text=avec preuve');
});

await step('CORTEX : source puis concept, niveau N0', async () => {
  await page.goto(BASE + '/cortex?onglet=sources');
  await page.click('button:has-text("Nouvelle source")');
  await fieldReq('Titre').fill('Système 1 / Système 2');
  await page.click('aside button:has-text("Enregistrer")');
  await page.waitForSelector('.byk-item:has-text("Système 1")', { timeout: 5000 });
  await page.goto(BASE + '/cortex');
  await page.click('button:has-text("Nouveau concept")');
  await fieldReq('Titre (obligatoire)').fill('Biais de confirmation');
  await fieldReq('Définition personnelle').fill('Chercher ce qui confirme ce que je crois déjà');
  await field('Source').selectOption({ label: 'Système 1 / Système 2' });
  await page.click('button:has-text("Enregistrer le concept")');
  await page.waitForSelector('.byk-badge:has-text("Capturé")');
  await page.waitForSelector('dd:has-text("N0 Capturé")');
});
await step('Activation impossible sans question ; question puis activation (J0 aujourd’hui)', async () => {
  await page.waitForSelector('text=Au moins une question avec sa correction');
  await page.click('button:has-text("Créer une question")');
  await fieldReq('Question').fill('Comment tester une hypothèse sans chercher à la confirmer ?');
  await fieldReq('Correction').fill('Chercher activement ce qui pourrait la réfuter');
  await page.click('button:has-text("Enregistrer la question")');
  await page.click('button:has-text("Activer les révisions")');
  await page.waitForSelector('.byk-milestones li:has-text("J+30")');
  await page.waitForSelector('dd:has-text("N1 Compris")');
});
await step('Aucune révision due le jour J0', async () => {
  await page.goto(BASE + '/cortex?onglet=revisions');
  await page.waitForSelector('text=Aucune révision due');
});
await step('Lien concept → objectif visible des deux côtés', async () => {
  await page.goto(BASE + '/cortex');
  await page.click('.byk-item:has-text("Biais de confirmation")');
  await page.click('button:has-text("Ajouter un lien")');
  await page.fill('.byk-picker input[type="search"]', 'scrolling');
  await page.click('.byk-picker .byk-item:has-text("Réduire le scrolling")');
  await page.waitForSelector('.byk-linkrow:has-text("Réduire le scrolling")');
  await page.click('.byk-linkrow a:has-text("Réduire le scrolling")');
  await page.waitForSelector('.byk-linkrow:has-text("Biais de confirmation")');
});
await step('Doublon probable signalé, puis fusion d’un synonyme', async () => {
  await page.goto(BASE + '/cortex?nouveau=concept');
  await fieldReq('Titre (obligatoire)').fill('BIAIS de confirmation');
  await page.waitForSelector('text=Doublon probable');
  await fieldReq('Titre (obligatoire)').fill('Confirmation bias');
  await page.click('button:has-text("Enregistrer le concept")');
  await page.waitForSelector('.byk-badge:has-text("Capturé")');
  await page.goto(BASE + '/cortex');
  await page.click('.byk-item:has-text("Biais de confirmation")');
  await page.click('summary:has-text("Plus d\'options")');
  await fieldReq('Fusionner un synonyme').selectOption({ label: 'Confirmation bias' });
  await page.click('button:has-text("Fusionner")');
  await page.waitForSelector('text=Alias : Confirmation bias');
});
await page.screenshot({ path: `${OUT}/cortex-1280.png` });
await step('SCAN trouve un concept par son alias', async () => {
  await page.goto(BASE + '/scan?q=confirmation%20bias');
  await page.waitForSelector('.byk-item:has-text("Biais de confirmation")');
});

await step('J+1 (horloge avancée) : révision due dans FOCUS et CORTEX', async () => {
  const j1 = new Date(); j1.setDate(j1.getDate() + 1); j1.setHours(12, 0, 0, 0); // lendemain midi, quelle que soit l'heure d'exécution
  await page.clock.setFixedTime(j1);
  await page.goto(BASE + '/');
  await page.waitForSelector('text=1 révision due');
  await page.goto(BASE + '/cortex?onglet=revisions');
  await page.waitForSelector('text=Dues aujourd\'hui (1)');
});
await step('Rappel actif : réponse conservée au rechargement, correction puis évaluation obligatoire', async () => {
  await page.click('a:has-text("Commencer le rappel")');
  await page.waitForSelector('textarea');
  await page.fill('textarea', 'Chercher ce qui pourrait réfuter');
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForSelector('textarea');
  await page.waitForTimeout(500);
  if ((await page.inputValue('textarea')) !== 'Chercher ce qui pourrait réfuter') throw new Error('réponse perdue');
  await page.click('button:has-text("Voir la correction")');
  await page.waitForSelector('text=Chercher activement ce qui pourrait la réfuter');
  await page.click('button:has-text("Enregistrer l\'évaluation")');
  await page.waitForSelector('text=Choisis une évaluation');
  await page.check('input[name="res"] >> nth=3');
  await page.waitForSelector('text=Consolidation demain');
  await page.screenshot({ path: `${OUT}/rappel-1280.png` });
  await page.click('button:has-text("Enregistrer l\'évaluation")');
  await page.waitForSelector('h1:has-text("Incorrect")');
  await page.waitForSelector('text=consolidation prévue');
});
await step('Après échec : rien de plus dû aujourd’hui, consolidation demain, jalon J+3 conservé', async () => {
  await page.goto(BASE + '/cortex');
  await page.click('.byk-item:has-text("Biais de confirmation")');
  await page.waitForSelector('text=consolidation prévue le');
  await page.waitForSelector('.byk-milestones li.is-upcoming:has-text("J+3")');
  await page.waitForSelector('.byk-milestones li.is-failed_open:has-text("J+1")');
});
await page.clock.setFixedTime(new Date());
for (const w of [360, 412, 768, 900, 1280]) {
  await page.setViewportSize({ width: w, height: 900 });
  for (const path of ['/horizon', '/cortex', '/cortex?onglet=revisions', '/cortex?onglet=sources', '/cortex?onglet=competences', '/cortex/rappel']) {
    await page.goto(BASE + path);
    await page.waitForTimeout(120);
    if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) ok(`Débordement ${path} à ${w}px`, false);
  }
}
await page.setViewportSize({ width: 412, height: 915 });
await step('HORIZON sur écran étroit : ouvrir l’objectif depuis l’arbre', async () => {
  await page.goto(BASE + '/horizon');
  await page.click('.byk-tree__node:has-text("Réduire le scrolling")', { timeout: 8000 });
  await page.screenshot({ path: `${OUT}/horizon-412.png`, fullPage: true });
});
ok('Aucun débordement horizontal (6 écrans × 5 largeurs)', !results.some((r) => r.name.startsWith('Débordement')));
ok('Aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
await browser.close();
for (const r of results) console.log(`${r.pass ? 'RÉUSSI' : 'ÉCHOUÉ'}  ${r.name}${r.extra ? ' — ' + r.extra : ''}`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
