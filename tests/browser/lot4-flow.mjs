// Parcours Lot 4 dans un vrai navigateur, hors ligne : PRISME (indicateurs choisis, mesure, finance, body, bilan),
// CODEX (R10 à confirmer), NEXUS (export consenti, import contrôlé), ENGRAM, Rappels (état honnête).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const { chromium } = pw;
const BASE = process.env.BASE ?? 'http://localhost:4173';
const OUT = process.env.OUT ?? '.';
const results = [];
const ok = (name, cond, extra = '') => results.push({ name, pass: !!cond, extra });
const step = async (name, fn) => { try { await fn(); ok(name, true); } catch (e) { ok(name, false, String(e.message).split('\n')[0]); await page.screenshot({ path: `${OUT}/fail4-${results.length}.png`, fullPage: true }).catch(() => {}); } };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
await page.clock.setFixedTime(new Date('2026-12-08T10:00:00')); // mardi

await page.goto(BASE);
await page.waitForSelector('text=Se connecter');
await page.evaluate(() => navigator.serviceWorker.ready);
await page.evaluate(() => localStorage.setItem('byk-last-user', JSON.stringify({ id: '88888888-8888-8888-8888-888888888888', email: 'lot4@exemple.local' })));
await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('h1:has-text("FOCUS")');
const field = (label, root = page.locator('main')) => root.locator('label.byk-field').filter({ has: page.locator(':scope > span', { hasText: label }) }).locator('input, textarea, select').first();

await step('Navigation : ENGRAM, CODEX, NEXUS dans le rail et dans Plus', async () => {
  for (const n of ['ENGRAM', 'CODEX', 'NEXUS', 'PRISME']) await page.waitForSelector(`.byk-rail a:has-text("${n}")`);
  await page.goto(BASE + '/plus');
  for (const n of ['ENGRAM', 'CODEX', 'NEXUS']) await page.waitForSelector(`.byk-item:has-text("${n}")`);
});
await step('PRISME vide : aucun indicateur actif par défaut', async () => {
  await page.goto(BASE + '/prisme');
  await page.waitForSelector('text=rien n\'est activé par défaut');
});
await step('Activer COG03 ; mesure future refusée ; hors échelle refusée ; mesure valide affichée', async () => {
  await page.click('a:has-text("Choisir mes indicateurs")');
  const cb = page.locator('label.byk-radio', { hasText: 'COG03' }).locator('input');
  await cb.click();
  await page.waitForFunction(() => [...document.querySelectorAll('label.byk-radio')].find((l) => l.textContent.includes('COG03'))?.querySelector('input')?.checked);
  await page.goto(BASE + '/prisme');
  await page.locator('.byk-kpi', { hasText: 'Énergie déclarée' }).click();
  await page.waitForSelector('h2:has-text("Énergie déclarée")');
  await page.waitForSelector('text=À renseigner');
  await field('Date').fill('2026-12-09');
  await field('Valeur').fill('3');
  await page.click('button:has-text("Ajouter une mesure")');
  await page.waitForSelector('text=futur');
  await field('Date').fill('2026-12-07');
  await field('Valeur').fill('9');
  await page.click('button:has-text("Ajouter une mesure")');
  await page.waitForSelector('text=entre 1 et 5');
  await field('Valeur').fill('4');
  await page.click('button:has-text("Ajouter une mesure")');
  await page.waitForSelector('figure.byk-chart, .byk-chart');
  await page.waitForFunction(() => document.body.innerText.includes('1 / 30') || /couverture|3 %|3\s?%/i.test(document.body.innerText));
});
await step('Finance : dépenses manquantes → épargne « À renseigner », jamais 0', async () => {
  await page.goto(BASE + '/prisme?onglet=finance');
  await field('Revenus du mois').fill('500000');
  await page.click('button:has-text("Enregistrer la période")');
  await page.waitForSelector('text=Période enregistrée localement');
  const row = page.locator('table.byk-table tbody tr').first();
  await row.waitFor();
  const cells = await row.locator('td').allInnerTexts();
  if (cells[5] !== 'À renseigner') throw new Error(`épargne = ${cells[5]}`);
  await field('Dépenses du mois').fill('350000');
  await page.click('button:has-text("Enregistrer la période")');
  await page.waitForFunction(() => document.querySelector('table.byk-table tbody tr td:nth-child(6)')?.textContent?.includes('150'));
});
await step('Body : séance enregistrée, progression par exercice', async () => {
  await page.goto(BASE + '/prisme?onglet=body');
  await field('Type').fill('Musculation');
  await field('Exercice').fill('Pompes');
  await field('Répétitions').fill('15');
  await page.click('button:has-text("Enregistrer la séance")');
  await page.waitForSelector('text=Musculation');
  await page.locator('label.byk-field', { hasText: 'Exercice' }).locator('select').selectOption('Pompes');
  await page.waitForSelector('td:has-text("15")');
});
await step('Bilan hebdomadaire : décision → action brouillon explicite, validation', async () => {
  await page.goto(BASE + '/prisme?onglet=bilans');
  await page.click('button:has-text("Semaine")');
  await page.locator('label.byk-field').first().locator('textarea').fill('Trois séances, rythme correct.');
  await page.fill('input[aria-label="Décision 1"]', 'Bloquer deux créneaux de lecture');
  await page.click('button:has-text("Enregistrer le brouillon")');
  await page.click('button:has-text("Créer l\'action (brouillon)")');
  await page.waitForFunction(() => !document.body.innerText.includes("Créer l'action (brouillon)"));
  await page.click('button:has-text("Valider le bilan")');
  await page.waitForSelector('h2:has-text("validé")');
  await page.goto(BASE + '/actions');
  await page.click('button:has-text("Brouillons")');
  await page.waitForSelector('text=Bloquer deux créneaux de lecture');
});
await step('CODEX : R10 proposé à confirmer, rien enregistré avant confirmation', async () => {
  await page.goto(BASE + '/codex');
  await page.waitForSelector('text=À confirmer');
  const n0 = await page.locator('input[aria-label^="Proposition"]').count();
  if (n0 !== 7) throw new Error(`propositions = ${n0}`);
  await page.fill('input[aria-label="Proposition 1"]', 'Maîtriser mes réactions');
  await page.locator('button:has-text("Confirmer l\'information")').first().click();
  await page.waitForSelector('li:has-text("Maîtriser mes réactions") >> text=Reformuler');
  await page.locator('button:has-text("Écarter")').first().click();
  await page.waitForFunction(() => document.querySelectorAll('input[aria-label^="Proposition"]').length === 5);
});
await step('NEXUS export : finance exclue par défaut, Markdown généré', async () => {
  await page.goto(BASE + '/nexus');
  const fin = page.locator('label', { hasText: /^\s*Finance/ }).locator('input[type=checkbox]').first();
  if (await fin.isChecked()) throw new Error('finance cochée par défaut');
  await page.click('button:has-text("Générer le contexte")');
  await page.waitForSelector('button:has-text("Copier pour CORE")');
  await page.waitForSelector('text=responseId');
});
await step('NEXUS import : texte libre → note ; JSON → verdicts, application idempotente', async () => {
  await page.goto(BASE + '/nexus?onglet=import');
  await field('Réponse de CORE').fill('Bonne semaine, continue.');
  await page.click('button:has-text("Analyser")');
  await page.waitForSelector('text=pas une réponse structurée');
  const resp = { format: 'byakugan-core-link', formatVersion: 1, responseId: 'R-test-1', synthesis: { facts: [{ text: 'Trois séances.' }] }, proposals: [
    { id: 'a', op: 'create_action', values: { title: 'Préparer la revue mensuelle' }, justification: 'Fin de mois proche.' },
    { id: 'b', op: 'delete_goal', values: {} },
  ] };
  await field('Réponse de CORE').fill('```json\n' + JSON.stringify(resp) + '\n```');
  await page.click('button:has-text("Analyser")');
  await page.waitForSelector('.byk-badge:has-text("Refusée")');
  await page.locator('li.byk-card', { hasText: 'Créer une action' }).locator('input[type=checkbox]').check().catch(async () => {
    await page.locator('li.byk-card').first().locator('input[type=checkbox]').check();
  });
  await page.click('button:has-text("Appliquer la sélection")');
  await page.waitForSelector('text=1 proposition(s) appliquée(s)');
  await page.waitForSelector('.byk-badge:has-text("Déjà appliquée")');
  await page.waitForSelector('text=déjà été importée');
  await page.goto(BASE + '/actions');
  await page.click('button:has-text("Brouillons")');
  await page.waitForSelector('text=Préparer la revue mensuelle');
});
await step('ENGRAM : journal des faits passés (mesure, séance, bilan)', async () => {
  await page.goto(BASE + '/engram');
  await page.waitForSelector('h1:has-text("ENGRAM")');
  await page.locator('label.byk-field', { hasText: 'Période' }).locator('select').selectOption('30');
  await page.waitForSelector('text=Musculation');
});
await step('Rappels : état réel de l’appareil, préférences enregistrées, aucune promesse d’exactitude', async () => {
  await page.goto(BASE + '/reglages');
  await page.waitForSelector('h2:has-text("Rappels")');
  await page.waitForSelector('text=l’heure n’est pas exacte');
  await page.waitForSelector('dd:has-text("Non abonné"), dd:has-text("ne prend pas en charge")');
  await page.locator('label.byk-radio', { hasText: 'Révisions dues' }).locator('input').check();
  await field('Silence à partir de').fill('23:00');
  await page.click('button:has-text("Enregistrer les préférences")');
  await page.waitForSelector('text=Préférences enregistrées');
  await page.reload();
  await page.waitForSelector('h2:has-text("Rappels")');
  if (!(await page.locator('label.byk-radio', { hasText: 'Révisions dues' }).locator('input').isChecked())) throw new Error('préférence non persistée');
});
await step('PULSE : heure de rappel en champ horaire', async () => {
  await page.goto(BASE + '/pulse');
  await page.click('header button.byk-btn--primary:has-text("Routine")');
  await page.click('summary:has-text("Plus de champs")');
  await page.waitForSelector('label.byk-field:has-text("Rappel souhaité") input[type=time]');
  await page.waitForSelector('text=Heure non garantie');
});

for (const w of [320, 412, 700, 1024, 1440]) {
  await page.setViewportSize({ width: w, height: 900 });
  for (const path of ['/prisme', '/prisme?onglet=finance', '/prisme?onglet=body', '/codex', '/nexus', '/engram', '/reglages']) {
    await page.goto(BASE + path);
    await page.waitForTimeout(120);
    if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) ok(`Débordement ${path} à ${w}px`, false, await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(-3).map((e) => `${e.tagName}.${e.className} « ${e.textContent.slice(0, 30)} »`).join(' ; ')));
  }
}
await page.setViewportSize({ width: 412, height: 915 });
for (const [n, p] of [['prisme', '/prisme'], ['codex', '/codex'], ['nexus', '/nexus'], ['reglages', '/reglages']]) {
  await page.goto(BASE + p); await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/${n}-412.png`, fullPage: true });
}
ok('Aucun débordement horizontal (7 écrans × 5 largeurs)', !results.some((r) => r.name.startsWith('Débordement')));
ok('Aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
await browser.close();
for (const r of results) console.log(`${r.pass ? 'RÉUSSI' : 'ÉCHOUÉ'}  ${r.name}${r.extra ? ' — ' + r.extra : ''}`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
