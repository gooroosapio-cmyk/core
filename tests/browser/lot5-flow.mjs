// Parcours Lot 5 dans un vrai navigateur, hors ligne : restauration avec aperçu (volume réel ~3 300 objets),
// second import sans doublon, fichier altéré, exports CSV/Markdown/JSON, pièces jointes, performances,
// accessibilité automatisée (axe-core, 6 combinaisons mode × accent), clavier seul, texte agrandi + zoom 200 %.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { makeFixture } from './fixture.mjs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const { chromium } = pw;
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const BASE = process.env.BASE ?? 'http://localhost:4173';
const OUT = process.env.OUT ?? '.';
const results = [];
const ok = (name, cond, extra = '') => results.push({ name, pass: !!cond, extra });
const step = async (name, fn) => { try { const x = await fn(); ok(name, true, x ?? ''); } catch (e) { ok(name, false, String(e.message).split('\n')[0]); await page.screenshot({ path: `${OUT}/fail5-${results.length}.png`, fullPage: true }).catch(() => {}); } };

const USER = '55555555-5555-4555-8555-555555555555';
const fixture = makeFixture(USER);
const fixtureText = JSON.stringify(fixture);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
await page.clock.setFixedTime(new Date('2026-12-08T10:00:00'));

await page.goto(BASE);
await page.waitForSelector('text=Se connecter');
await page.evaluate(() => navigator.serviceWorker.ready);
await page.evaluate((id) => localStorage.setItem('byk-last-user', JSON.stringify({ id, email: 'lot5-test@exemple.local' })), USER);
await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('h1:has-text("FOCUS")');
const upload = (name, text) => page.locator('input[type=file]').first().setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
const timings = {};

await step('Réglages → Sauvegarde ; aperçu d’un fichier altéré : lignes isolées, empreinte signalée, rien d’écrit', async () => {
  await page.goto(BASE + '/reglages');
  await page.click('a:has-text("Restaurer, exports CSV et Markdown")');
  await page.waitForSelector('h1:has-text("Sauvegarde et restauration")');
  const bad = JSON.parse(fixtureText);
  bad.objects = bad.objects.slice(0, 5);
  bad.objects.push({ id: 'pas-un-uuid', type: 'thought', data: {} }, { id: '99999999-9999-4999-8999-999999999999', type: 'licorne', data: {} });
  await upload('altere.json', JSON.stringify(bad));
  await page.waitForSelector('text=Aperçu (rien n\'est encore modifié)');
  await page.waitForSelector('text=Empreinte différente');
  await page.waitForSelector('text=type inconnu « licorne »');
  await upload('pas-json.json', 'ceci n’est pas du JSON');
  await page.waitForSelector('text=Fichier illisible');
});
await step('Restauration sur base vide : ~3 300 objets, aperçu chiffré puis import', async () => {
  const t0 = Date.now();
  await upload('sauvegarde-test.json', fixtureText);
  await page.waitForSelector('dd:has-text("Empreinte vérifiée")');
  timings.apercu = Date.now() - t0;
  const create = await page.locator('tr:has(th:has-text("À créer")) td').innerText();
  if (Number(create) !== fixture.objects.length) throw new Error(`à créer = ${create} / ${fixture.objects.length}`);
  const t1 = Date.now();
  await page.click('button:has-text("Importer")');
  await page.waitForSelector('text=Import terminé');
  timings.import = Date.now() - t1;
  return `${fixture.objects.length} objets · aperçu ${timings.apercu} ms · import ${timings.import} ms`;
});
await step('Second import du même fichier : aucun doublon (T46)', async () => {
  await upload('sauvegarde-test.json', fixtureText);
  await page.waitForSelector('button:has-text("Rien à importer")');
  const ident = await page.locator('tr:has(th:has-text("Identiques")) td').innerText();
  if (Number(ident) !== fixture.objects.length) throw new Error(`identiques = ${ident}`);
});
await step('Données restaurées utilisables : série, indicateur, recherche', async () => {
  await page.goto(BASE + '/pulse?onglet=routines');
  await page.waitForSelector('text=[TEST] Lecture du soir');
  await page.goto(BASE + '/scan?q=sujet%2042');
  await page.waitForSelector('text=Pensée numéro 42 sur le sujet 42');
});
const perf = async (path, sel) => { const t = Date.now(); await page.goto(BASE + path); await page.waitForSelector(sel); return Date.now() - t; };
await step('Performances avec ~3 300 objets (ouverture d’écran < 3 s)', async () => {
  const m = {
    FOCUS: await perf('/', 'h1:has-text("FOCUS")'),
    SCAN: await perf('/scan?q=concept', 'text=[TEST] Concept 1'),
    PULSE: await perf('/pulse', '.byk-cell'),
    CORTEX: await perf('/cortex', 'text=[TEST] Concept 0'),
    FORGE: await perf('/forge', 'text=[TEST] Pensée'),
    PRISME: await perf('/prisme', 'text=Énergie déclarée'),
    ENGRAM: await perf('/engram', 'text=Bilan du jour'),
  };
  Object.assign(timings, m);
  const slow = Object.entries(m).filter(([, v]) => v > 3000);
  if (slow.length) throw new Error(`lents : ${JSON.stringify(slow)}`);
  return Object.entries(m).map(([k, v]) => `${k} ${v} ms`).join(' · ');
});
const dl = async (label) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(`button:has-text("${label}")`)]); return { name: d.suggestedFilename(), text: readFileSync(await d.path(), 'utf8') }; };
await step('Exports partiels : CSV (BOM, « ; », pas de zéro inventé) et Markdown étiqueté partiel', async () => {
  await page.goto(BASE + '/sauvegarde');
  const ind = await dl('Indicateurs (CSV)');
  if (!ind.text.startsWith('﻿date;code;indicateur')) throw new Error('en-tête indicateurs');
  const lines = ind.text.trim().split('\r\n');
  if (!lines.some((l) => l.includes(';COG03;'))) throw new Error('COG03 absent');
  if (lines.some((l) => /;COG03;[^;]*;[^;]*;0;/.test(l))) throw new Error('zéro inventé');
  const ev = await dl('Journal des événements (CSV)');
  if (!ev.text.includes('Session')) throw new Error('événements');
  const occ = await dl('Occurrences de routines (CSV)');
  if (!occ.text.includes('[TEST] Lecture du soir;Manqué')) throw new Error('occurrences');
  const md = await dl('Connaissances (Markdown)');
  if (!md.text.includes('Export partiel') || !md.text.includes('### [TEST] Concept 0')) throw new Error('markdown');
});
await step('Pièce jointe hors ligne : gardée sur l’appareil, envoi en attente, ouverture', async () => {
  await page.goto(BASE + '/cortex');
  await page.click('text=[TEST] Concept 1');
  await page.locator('section[aria-label="Pièces jointes"] input[type=file]').first().setInputFiles({ name: 'schema.txt', mimeType: 'text/plain', buffer: Buffer.from('schéma de test') });
  await page.waitForSelector('text=envoi en attente');
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('section[aria-label="Pièces jointes"] button:has-text("Ouvrir")')]);
  if (readFileSync(await d.path(), 'utf8') !== 'schéma de test') throw new Error('contenu');
});
await step('Export complet : métadonnées des pièces jointes, fichiers signalés non inclus', async () => {
  await page.goto(BASE + '/sauvegarde');
  const full = JSON.parse((await dl('Export complet (JSON, restaurable)')).text);
  if (full.attachments.count !== 1 || full.attachments.onlyOnThisDevice !== 1) throw new Error(JSON.stringify(full.attachments));
  if (full.objects.length < fixture.objects.length) throw new Error('objets manquants');
});
await step('Clavier seul : capture ÉCLAIR (N, saisie, Ctrl+Entrée) retrouvée dans le SAS', async () => {
  await page.goto(BASE + '/');
  await page.waitForSelector('h1:has-text("FOCUS")');
  await page.locator('body').press('n');
  await page.keyboard.type('Capture au clavier seulement');
  await page.keyboard.press('Control+Enter');
  await page.waitForSelector('dialog.byk-dialog', { state: 'hidden' });
  await page.goto(BASE + '/sas');
  await page.waitForSelector('text=Capture au clavier seulement');
  await page.waitForSelector('text=50 plus récentes affichées');
});

// Accessibilité automatisée : WCAG 2.1 A/AA, violations « serious » et « critical ».
const PAGES = ['/', '/sas', '/pulse', '/cortex', '/forge', '/prisme', '/codex', '/nexus', '/sauvegarde', '/reglages', '/sync'];
const combos = [];
for (const mode of ['light', 'dark']) for (const accent of ['violet', 'sage', 'blue']) combos.push({ mode, accent });
const a11y = [];
for (const c of combos) {
  await page.evaluate((p) => localStorage.setItem('byk-prefs', JSON.stringify({ mode: p.mode, accent: p.accent, texture: true, largeText: false })), c);
  for (const path of PAGES) {
    await page.goto(BASE + path);
    await page.waitForSelector('main h1');
    await page.waitForTimeout(150);
    await page.evaluate(AXE);
    const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations
      .filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id} (${x.nodes.length}) ${x.nodes[0]?.target?.[0] ?? ''}`));
    for (const x of v) a11y.push(`${c.mode}/${c.accent} ${path} : ${x}`);
  }
}
ok(`Accessibilité axe-core : 0 violation grave (${PAGES.length} écrans × 6 combinaisons)`, a11y.length === 0, [...new Set(a11y)].slice(0, 12).join(' | '));

await step('Texte agrandi + zoom 200 % (viewport 640 px) : pas de débordement, ÉCLAIR et navigation accessibles', async () => {
  await page.evaluate(() => localStorage.setItem('byk-prefs', JSON.stringify({ mode: 'light', accent: 'violet', texture: true, largeText: true })));
  await page.setViewportSize({ width: 640, height: 450 });
  const bad = [];
  for (const path of PAGES) {
    await page.goto(BASE + path);
    await page.waitForSelector('main h1');
    if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) bad.push(path);
  }
  if (bad.length) throw new Error(`débordement : ${bad.join(', ')}`);
  await page.waitForSelector('.byk-fab', { state: 'visible' });
  await page.waitForSelector('.byk-bottom-nav a:has-text("Plus")', { state: 'visible' });
  await page.screenshot({ path: `${OUT}/zoom200-sauvegarde.png`, fullPage: false });
});
await page.setViewportSize({ width: 412, height: 915 });
await page.evaluate(() => localStorage.setItem('byk-prefs', JSON.stringify({ mode: 'system', accent: 'violet', texture: true, largeText: false })));
await page.goto(BASE + '/sauvegarde'); await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/sauvegarde-412.png`, fullPage: true });
ok('Aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
await browser.close();
for (const r of results) console.log(`${r.pass ? 'RÉUSSI' : 'ÉCHOUÉ'}  ${r.name}${r.extra ? ' — ' + r.extra : ''}`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
