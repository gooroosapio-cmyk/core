// Parcours P1 dans un vrai navigateur, hors ligne : finance détaillée (comptes, transfert neutre, source qui fait foi),
// laboratoire de corrélations (≥ 30 paires), hypothèse → expérience, tableau de pensée (T54), carte globale et chemin,
// import de notes, exercices via NEXUS, accessibilité et petites largeurs.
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
const step = async (name, fn) => { try { const x = await fn(); ok(name, true, x ?? ''); } catch (e) { ok(name, false, String(e.message).split('\n').filter((l, i) => i === 0 || /intercepts|waiting for|resolved/.test(l)).slice(0, 4).join(' ⏎ ')); await page.screenshot({ path: `${OUT}/fail-p1-${results.length}.png`, fullPage: true }).catch(() => {}); } };

// Jeu de test synthétique [TEST] (compte de test dédié).
const USER = '88888888-8888-4888-8888-888888888888';
const objects = [];
const at = '2026-10-01T08:00:00.000Z';
const add = (type, data, naturalKey = null) => { const id = randomUUID(); objects.push({ id, type, data: { ...data, createdAt: at }, naturalKey, deleted: false, createdAt: at, updatedAt: at, serverRev: null, pending: 0 }); return id; };
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const vSleep = add('variable', { code: 'BOD04', title: 'Sommeil', pillar: 'body', unit: 'h', active: true });
const vEnergy = add('variable', { code: 'COG03', title: 'Énergie déclarée', pillar: 'cognition', unit: '1–5', active: true });
for (let i = 0; i < 40; i++) {
  const d = addDays('2026-10-30', i);
  const s = 6 + (i % 4) * 0.5;
  add('measure', { variableId: vSleep, code: 'BOD04', value: s, unit: 'h', date: d, method: 'manual', source: 'manual' });
  add('measure', { variableId: vEnergy, code: 'COG03', value: Math.min(5, Math.max(1, Math.round(s - 4 + (i % 3 === 0 ? 1 : 0)))), unit: '1–5', date: d, method: 'manual', source: 'manual' });
}
const kA = add('knowledge', { title: '[TEST] Arithmétique', definition: 'Calcul sur les nombres', status: 'active', aliases: [], tags: [], history: [] });
const kB = add('knowledge', { title: '[TEST] Algèbre', definition: 'Calcul littéral', status: 'active', aliases: [], tags: [], history: [] });
const kC = add('knowledge', { title: '[TEST] Calcul différentiel', definition: 'Dérivées', status: 'active', aliases: [], tags: [], history: [] });
add('relation', { kind: 'EST_PREREQUIS_DE', fromId: kA, fromType: 'knowledge', toId: kB, toType: 'knowledge', origin: 'user', status: 'validated' });
add('relation', { kind: 'EST_PREREQUIS_DE', fromId: kB, fromType: 'knowledge', toId: kC, toType: 'knowledge', origin: 'user', status: 'validated' });
const t1 = add('thought', { text: '[TEST] Idée vitrine', status: 'inbox' });
add('thought', { text: '[TEST] Idée atelier', status: 'inbox' });
const payload = { objects, pendingOps: [], conflicts: [] };
const fixture = { format: 'byakugan-export', version: 1, schema: 1, app: 'fixture', exportedAt: '2026-12-08T08:00:00.000Z', ownerId: USER, timezone: 'Africa/Abidjan', partial: false, attachments: { count: 0 }, counts: {}, sha256: createHash('sha256').update(JSON.stringify(payload)).digest('hex'), ...payload };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
await page.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
await page.goto(BASE);
await page.waitForSelector('text=Se connecter');
await page.evaluate(() => navigator.serviceWorker.ready);
await page.evaluate((id) => localStorage.setItem('byk-last-user', JSON.stringify({ id, email: 'p1-test@exemple.local' })), USER);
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

const fin = 'section[aria-labelledby="fin-acc"]';
const tx = 'section[aria-labelledby="fin-tx"]';
await step('Finance : deux comptes, revenu, dépense, transfert interne neutre (T53), export CSV', async () => {
  await page.goto(BASE + '/prisme?onglet=finance');
  for (const [name, kind, bal] of [['[TEST] Banque', 'current', '100000'], ['[TEST] Épargne', 'savings', '0']]) {
    await page.click(`${fin} button:has-text("Ajouter un compte")`);
    await page.fill(`${fin} label:has-text("Nom du compte") input`, name);
    await page.selectOption(`${fin} label:has-text("Type") select`, kind);
    await page.fill(`${fin} label:has-text("Solde initial") input`, bal);
    await page.fill(`${fin} label:has-text("Date du solde initial") input`, '2026-11-01');
    await page.click(`${fin} button:has-text("Enregistrer le compte")`);
    await page.waitForSelector(`${fin} td:has-text("${name}")`);
  }
  const addTx = async (kind, amount, cat, to) => {
    await page.selectOption(`${tx} label:has-text("Type") select`, kind);
    await page.fill(`${tx} label:has-text("Date") input`, '2026-12-02');
    await page.fill(`${tx} label:has-text("Montant") input`, amount);
    if (to) await page.selectOption(`${tx} label:has-text("Vers") select`, { label: to });
    else await page.fill(`${tx} label:has-text("Catégorie") input`, cat);
    await page.click(`${tx} button:has-text("Enregistrer la transaction")`);
  };
  await addTx('income', '400000', 'Salaire');
  await page.waitForSelector(`${tx} td:has-text("Revenu")`);
  await addTx('expense', '50000', 'Logement');
  await page.waitForSelector(`${tx} td:has-text("Logement")`);
  await addTx('transfer', '100000', null, '[TEST] Épargne');
  await page.waitForSelector(`${tx} td:has-text("neutre")`);
  await page.waitForSelector(`${tx} p:has-text("Dépenses nettes") strong:has-text("50")`);
  await page.waitForSelector(`${tx} >> text=1 transfert(s) interne(s) exclu(s)`);
  const bal = await page.locator(`${fin} tr:has-text("[TEST] Épargne") td`).nth(3).innerText();
  if (!/100/.test(bal)) throw new Error(`solde épargne ${bal}`);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Exporter les transactions (CSV)")')]);
  if (!/\.csv$/.test(dl.suggestedFilename())) throw new Error(dl.suggestedFilename());
});

await step('Finance : totaux saisis ET transactions → conflit signalé, choix explicite de la source', async () => {
  await page.fill('label:has-text("Revenus du mois") input', '999999');
  await page.click('button:has-text("Enregistrer la période")');
  await page.waitForSelector('section[aria-labelledby="fin-auth"] >> text=Source non choisie');
  await page.click('section[aria-labelledby="fin-auth"] label:has-text("Transactions")');
  await page.waitForSelector('td:has-text("Transactions")');
  if (await page.locator('section[aria-labelledby="fin-auth"] >> text=Source non choisie').count()) throw new Error('conflit toujours affiché');
});

await step('Corrélations : matrice, coefficient publié à ≥ 30 paires, avertissements, hypothèse enregistrée', async () => {
  await page.goto(BASE + '/prisme?onglet=correlations');
  await page.waitForSelector('table[aria-label="Matrice des associations"] td:has-text("/ 90")');
  await page.waitForSelector('section[aria-labelledby="lab-pair"] >> text=Coefficient');
  const coef = await page.locator('section[aria-labelledby="lab-pair"] p:has-text("Coefficient") strong').innerText();
  if (!/^-?\d/.test(coef)) throw new Error(`coefficient ${coef}`);
  await page.waitForSelector('text=Corrélation ≠ causalité');
  await page.fill('label:has-text("Hypothèse à tester") input', '[TEST] Mieux dormir, plus d’énergie');
  await page.click('button:has-text("Enregistrer l\'hypothèse")');
  await page.waitForSelector('section[aria-labelledby="lab-hyp"] strong:has-text("[TEST] Mieux dormir")');
  await page.selectOption('label:has-text("Décalage") select', '7');
  await page.waitForSelector('section[aria-labelledby="lab-pair"] >> text=décalage : 7 j');
});

await step('Expérience depuis l’hypothèse : protocole, comparaison référence/intervention, conclusion', async () => {
  await page.click('section[aria-labelledby="lab-hyp"] button:has-text("Créer une expérience")');
  await page.waitForSelector('h2:has-text("Protocole")');
  await page.fill('label:has-text("Question") input', '[TEST] Coucher plus tôt aide-t-il ?');
  await page.fill('label:has-text("Référence : début") input', '2026-11-01');
  await page.fill('label:has-text("Référence : fin") input', '2026-11-14');
  await page.fill('label:has-text("Intervention choisie") input', 'Coucher avant 23 h');
  await page.fill('label:has-text("Intervention : début") input', '2026-11-15');
  await page.fill('label:has-text("Intervention : fin") input', '2026-12-05');
  await page.fill('label:has-text("Règle d\'arrêt") input', 'Arrêter si contrainte familiale');
  await page.click('button:has-text("Enregistrer le protocole")');
  await page.waitForSelector('h3:has-text("Comparaison")');
  await page.waitForSelector('td:has-text("Principal")');
  await page.fill('label:has-text("Conclusion") textarea', '[TEST] Légère hausse, cause non prouvée');
  await page.click('button:has-text("Enregistrer la conclusion")');
  await page.waitForSelector('.byk-badge:has-text("Conclue")');
});

await step('Tableau de pensée : création, cartes, déplacement, groupe, retrait sans suppression (T54)', async () => {
  await page.goto(BASE + '/forge?onglet=tableaux');
  await page.fill('label:has-text("Nouveau tableau") input', '[TEST] Projet vitrine');
  await page.click('button:has-text("Créer")');
  await page.waitForSelector('h2:has-text("[TEST] Projet vitrine")');
  await page.fill('label:has-text("Chercher une pensée") input', '[TEST]');
  await page.click('button.byk-chip:has-text("Idée vitrine")');
  await page.waitForSelector('.byk-board__card:has-text("Idée vitrine")');
  await page.click('button.byk-chip:has-text("Idée atelier")');
  await page.waitForSelector('.byk-board__card:has-text("Idée atelier")');
  const card = page.locator('.byk-board__card:has-text("Idée vitrine")');
  await page.evaluate(() => document.querySelector('.byk-board').scrollIntoView({ block: 'center' }));
  const before = await card.boundingBox();
  const b = before;
  await page.mouse.move(b.x + 20, b.y + 10); await page.mouse.down(); await page.mouse.move(b.x + 220, b.y + 160, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(200);
  await page.reload(); await page.waitForSelector('.byk-board__card:has-text("Idée vitrine")');
  await page.evaluate(() => document.querySelector('.byk-board').scrollIntoView({ block: 'center' }));
  const after = await page.locator('.byk-board__card:has-text("Idée vitrine")').boundingBox();
  if (Math.abs(after.x - before.x) < 50) throw new Error('position non sauvegardée');
  await page.click('.byk-board__card:has-text("Idée vitrine")');
  await page.click('button[aria-label="Déplacer en bas"]');
  await page.fill('label:has-text("Nouveau groupe") input', 'Pistes');
  await page.click('form:has(label:has-text("Nouveau groupe")) button:has-text("Ajouter")');
  await page.selectOption('label:has-text("Groupe") select', { label: 'Pistes' });
  await page.waitForSelector('.byk-board__card:has-text("Idée vitrine") .byk-badge:has-text("Pistes")');
  await page.click('button:has-text("Retirer du tableau")');
  await page.waitForSelector('text=l’objet et ses liens sont conservés');
  if (await page.locator('.byk-board__card:has-text("Idée vitrine")').count()) throw new Error('carte encore là');
  await page.goto(BASE + `/forge?t=${t1}`);
  await page.waitForSelector('text=[TEST] Idée vitrine');
});

await step('CORTEX : parcours et lacunes, carte globale, chemin entre deux concepts', async () => {
  await page.goto(BASE + `/cortex?c=${kC}`);
  await page.waitForSelector('section[aria-label="Parcours et lacunes"] >> text=2 prérequis');
  const first = await page.locator('section[aria-label="Parcours et lacunes"] ol li').first().innerText();
  if (!first.includes('Arithmétique')) throw new Error(`ordre : ${first}`);
  await page.goto(BASE + '/graphe');
  await page.waitForSelector('section[aria-labelledby="gm-h"] svg.byk-graph');
  const pf = 'section[aria-labelledby="pf-h"]';
  await page.fill(`${pf} label:has-text("Départ") input`, 'Arithm');
  await page.click(`${pf} button:has-text("[TEST] Arithmétique")`);
  await page.fill(`${pf} label:has-text("Arrivée") input`, 'Calcul diff');
  await page.click(`${pf} button:has-text("[TEST] Calcul différentiel")`);
  await page.waitForSelector(`${pf} ol[aria-label="Chemin en 2 relation(s)"]`);
});

await step('Import de notes : aperçu, doublon décoché, concepts capturés et relation', async () => {
  await page.goto(BASE + '/cortex?onglet=import');
  const md = '# [TEST] Effet de halo\nUn trait influence le jugement global. [[[TEST] Algèbre]]\n# [TEST] Algèbre\nDoublon\n';
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from(md) });
  await page.waitForSelector('h3:has-text("Aperçu : 2 note(s)")');
  await page.waitForSelector('text=doublon probable de');
  await page.click('button:has-text("Importer la sélection")');
  await page.waitForSelector('text=1 concept(s) capturé(s) et 1 relation(s) créés');
  await page.goto(BASE + '/cortex');
  await page.click('text=[TEST] Effet de halo');
  await page.waitForSelector('dt:has-text("Extrait importé")');
});

await step('NEXUS : demande d’exercices pour un concept choisi', async () => {
  await page.goto(BASE + '/nexus');
  await page.selectOption('label:has-text("Type de contexte") select', 'exercises');
  await page.click('fieldset:has-text("Concepts pour lesquels") label:has-text("[TEST] Algèbre")');
  await page.click('button:has-text("Générer le contexte")');
  await page.waitForSelector('pre.byk-pre-block:has-text("Exercices demandés")');
  const pre = await page.locator('pre.byk-pre-block').innerText();
  if (!pre.includes('exerciseTargets') || (pre.match(/"existingQuestions"/g) ?? []).length !== 1) throw new Error('périmètre des exercices incorrect');
});

const a11y = [];
for (const path of ['/prisme?onglet=finance', '/prisme?onglet=correlations', '/prisme?onglet=experiences', '/forge?onglet=tableaux', '/graphe', '/cortex?onglet=import', `/cortex?c=${kC}`]) {
  await page.goto(BASE + path);
  await page.waitForSelector('main h1');
  await page.waitForTimeout(150);
  await page.addScriptTag({ content: AXE });
  const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.filter((x) => ['serious', 'critical'].includes(x.impact)).map((x) => `${x.id}(${x.nodes.length})`));
  a11y.push(...v.map((x) => `${path}:${x}`));
}
ok('Accessibilité axe-core : 0 violation grave sur les écrans P1', a11y.length === 0, a11y.join(' | '));

await step('Largeurs 360 et 412 px : pas de débordement (finance, corrélations, tableaux, graphe)', async () => {
  for (const w of [360, 412]) {
    await page.setViewportSize({ width: w, height: 800 });
    for (const path of ['/prisme?onglet=finance', '/prisme?onglet=correlations', '/forge?onglet=tableaux', '/graphe']) {
      await page.goto(BASE + path); await page.waitForSelector('main h1'); await page.waitForTimeout(100);
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error(`${path} à ${w}px`);
    }
  }
  await page.goto(BASE + '/prisme?onglet=correlations'); await page.waitForSelector('svg[aria-label^="Nuage"]');
  await page.screenshot({ path: `${OUT}/correlations-412.png`, fullPage: true });
});
ok('Aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
await browser.close();
for (const r of results) console.log(`${r.pass ? 'RÉUSSI' : 'ÉCHOUÉ'}  ${r.name}${r.extra ? ' — ' + r.extra : ''}`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
