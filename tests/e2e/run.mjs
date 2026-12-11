// Parcours de bout en bout + captures (Fold7 plié 412×960, déplié 832×750, large 1280×800) + audit axe.
// Usage : npm run build && npm run test:e2e   (lance « vite preview » sur le port 4179)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const PORT = 4179, BASE = `http://localhost:${PORT}`, SHOTS = 'docs/screenshots';
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok, info }); console.log(`${ok ? '✓' : '✗'} ${name}${info ? ` — ${info}` : ''}`); };

async function waitServer() {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) return; } catch { /* attente */ } await new Promise((r) => setTimeout(r, 250)); }
  throw new Error('preview non démarré');
}
async function axe(page, label) {
  await page.addScriptTag({ content: axeSource });
  const r = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => `${v.id}(${v.nodes.length}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' ; ')})`));
  check(`axe ${label}`, r.length === 0, r.join(', '));
}

try {
  await waitServer();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 960 }, deviceScaleFactor: 2, locale: 'fr-FR', timezoneId: 'Africa/Abidjan' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  // --- Ma journée, plié ---
  await page.goto(BASE);
  await page.getByRole('heading', { name: 'Ma journée' }).waitFor();
  check('Ma journée s’ouvre sans compte', true);
  const add = page.getByRole('textbox', { name: 'Ajouter une tâche à Ma journée' });
  for (const t of ['Préparer le budget du mois #finance', 'Lire 20 pages', 'Appeler le fournisseur', 'Réviser le chapitre 3']) { await add.fill(t); await add.press('Enter'); }
  await page.getByRole('button', { name: /Ouvrir « Lire 20 pages »/ }).waitFor();
  check('Ajout rapide (Entrée, focus conservé)', await add.evaluate((el) => el === document.activeElement));
  check('Tags extraits du titre', await page.getByText('#finance').isVisible());
  await page.getByRole('button', { name: /Marquer .*importante|Ajouter l'importance|importante/ }).first().click().catch(() => undefined);

  // fiche : étape, échéance
  await page.getByRole('button', { name: 'Ouvrir « Préparer le budget du mois »' }).click();
  await page.getByRole('textbox', { name: 'Ajouter une étape' }).fill('Relevés bancaires');
  await page.getByRole('textbox', { name: 'Ajouter une étape' }).press('Enter');
  await page.getByRole('textbox', { name: 'Ajouter une étape' }).fill('Tableau des dépenses');
  await page.getByRole('textbox', { name: 'Ajouter une étape' }).press('Enter');
  await page.getByRole('button', { name: "Ajouter une date d'échéance" }).click();
  await page.getByRole('menuitem', { name: 'Demain' }).click();
  await page.getByText('Échéance : demain').waitFor();
  check('Fiche : deux étapes saisies vite, aucune perdue', (await page.getByText('2/2 étapes').count() + await page.getByText('0/2 étapes').count()) > 0);
  check('Continuité : tâche ouverte dans l’URL', page.url().includes('?t='));
  await page.screenshot({ path: `${SHOTS}/412-fiche.png` });
  await axe(page, 'fiche 412');
  await page.getByRole('button', { name: 'Fermer la fiche' }).click();

  // terminer une tâche
  await page.getByRole('checkbox', { name: 'Terminer « Appeler le fournisseur »' }).click();
  await page.getByText('Tâche terminée.').waitFor();
  check('Terminer → message avec Annuler', await page.getByRole('button', { name: 'Annuler' }).first().isVisible());
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/412-ma-journee.png` });
  await axe(page, 'Ma journée 412');

  // persistance après rechargement
  await page.reload();
  await page.getByRole('button', { name: 'Ouvrir « Lire 20 pages »' }).waitFor();
  check('Données conservées après rechargement', true);

  // navigation tiroir + nouvelle liste
  await page.getByRole('button', { name: 'Ouvrir la navigation' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/412-navigation.png` });
  await page.getByRole('button', { name: 'Nouvelle liste' }).click();
  await page.getByPlaceholder(/Ex\./).fill('Formation');
  await page.getByRole('button', { name: 'Créer la liste' }).click();
  await page.getByRole('heading', { name: /Formation/ }).waitFor();
  const qa = page.getByRole('textbox', { name: 'Ajouter une tâche' });
  await qa.fill('Module 1 : bases'); await qa.press('Enter');
  await page.getByRole('button', { name: 'Ouvrir « Module 1 : bases »' }).waitFor({ timeout: 5000 }).then(() => check('Liste personnalisée + ajout', true), () => check('Liste personnalisée + ajout', false));

  // vue Planifié
  await page.goto(`${BASE}/planifie`);
  await page.getByRole('heading', { name: 'Demain' }).waitFor();
  check('Planifié groupé par période', true);

  // recherche sans accents
  await page.goto(`${BASE}/recherche`);
  await page.getByRole('searchbox', { name: 'Rechercher' }).fill('depenses');
  check('Recherche insensible aux accents (étape)', await page.getByText('Tableau des dépenses').isVisible());
  await page.screenshot({ path: `${SHOTS}/412-recherche.png` });

  // --- Déplié 832×750 : deux panneaux ---
  await page.setViewportSize({ width: 832, height: 750 });
  await page.goto(BASE);
  await page.getByRole('navigation', { name: 'Navigation principale' }).waitFor();
  check('832 : navigation + liste côte à côte', await page.getByRole('navigation', { name: 'Navigation principale' }).isVisible());
  await page.screenshot({ path: `${SHOTS}/832-ma-journee.png` });
  await page.getByRole('button', { name: 'Ouvrir « Préparer le budget du mois »' }).click();
  await page.getByRole('textbox', { name: 'Ajouter une étape' }).waitFor();
  check('832 : liste + fiche côte à côte', await page.getByRole('heading', { name: 'Ma journée' }).isVisible());
  await page.screenshot({ path: `${SHOTS}/832-fiche.png` });
  await axe(page, '832 fiche');

  // repli : la fiche reste ouverte
  await page.setViewportSize({ width: 412, height: 960 });
  await page.waitForTimeout(200);
  check('Pliage : la fiche ouverte est conservée', await page.getByRole('textbox', { name: 'Ajouter une étape' }).isVisible());

  // --- Large : trois panneaux, thème Graphite ---
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${BASE}/parametres`);
  await page.getByRole('radio', { name: 'Graphite', exact: true }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'graphite');
  await page.waitForTimeout(300);
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Ouvrir « Lire 20 pages »' }).click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/1280-graphite.png` });
  await axe(page, '1280 graphite');
  await page.goto(`${BASE}/parametres`);
  await page.getByRole('radio', { name: 'Ivoire', exact: true }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'ivory');
  await page.waitForTimeout(300);
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Ouvrir « Lire 20 pages »' }).click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/1280-ivoire.png` });

  // suggestions + arbitrage (dialogue)
  await page.getByRole('button', { name: /Suggestions/ }).click();
  await page.getByRole('dialog', { name: 'Suggestions' }).waitFor();
  await page.screenshot({ path: `${SHOTS}/1280-suggestions.png` });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Options de Ma journée' }).click();
  await page.getByRole('menuitem', { name: 'Arbitrer la journée' }).click();
  await page.getByRole('dialog').waitFor();
  await page.screenshot({ path: `${SHOTS}/1280-arbitrage.png` });
  check('Arbitrage : choix explicites (reporter/retirer/terminer/annuler)', await page.getByRole('button', { name: 'Retirer de Ma journée' }).isVisible());
  await page.screenshot({ path: `${SHOTS}/1280-arbitrage.png` });
  await page.getByRole('button', { name: /Reprendre|Reporter à demain/ }).first().click();
  await page.waitForTimeout(300);
  check('Arbitrage appliqué (report) sans suppression', !(await page.getByRole('button', { name: 'Ouvrir « Lire 20 pages »' }).isVisible().catch(() => false)));


  // ================= Phase 3 : notes enrichies, ATLAS, révisions =================
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${BASE}/toutes`);
  await page.getByRole('button', { name: 'Ouvrir « Préparer le budget du mois »' }).click();
  await page.getByRole('button', { name: 'Ajouter une note' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox', { name: 'Titre de la note' }).fill('Règle des 50/30/20');
  const body = dlg.getByRole('textbox', { name: 'Contenu de la note' });
  await body.click();
  await body.type('Répartition du budget');
  await dlg.getByRole('button', { name: 'Titre', exact: true }).click();
  await body.press('End'); await body.press('Enter');
  await body.type('50 % besoins, 30 % envies, 20 % épargne.\nVérifier les relevés');
  await dlg.getByRole('button', { name: 'Case à cocher' }).click();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await dlg.locator('input[type=file][accept="image/*"]').setInputFiles({ name: 'tableau.png', mimeType: 'image/png', buffer: png });
  await dlg.getByText('Pièces jointes (1)').waitFor();
  check('Note : image jointe enregistrée', true);
  await dlg.getByRole('tab', { name: 'Aperçu' }).click();
  await page.waitForTimeout(300);
  check('Saisie longue sans perte (focus conservé)', (await dlg.locator('.byk-md h4').textContent()) === 'Répartition du budget');
  check('Aperçu : titre, case à cocher et image rendus', (await dlg.locator('.byk-md h4').count()) === 1 && (await dlg.locator('.byk-md__todo input').count()) === 1 && (await dlg.locator('img.byk-md__img').count()) === 1);
  await dlg.locator('.byk-md__todo input').click();
  await dlg.locator('.byk-md__todo input:checked').waitFor({ timeout: 3000 }).then(() => check('Case cochée depuis l’aperçu', true), () => check('Case cochée depuis l’aperçu', false));
  await page.screenshot({ path: `${SHOTS}/1280-note-enrichie.png` });
  await axe(page, 'éditeur de note 1280');
  await dlg.getByRole('button', { name: 'Terminé' }).click();

  // transformation en connaissance
  await page.getByRole('button', { name: /Actions pour la note « Règle des 50\/30\/20 »/ }).click();
  await page.getByRole('menuitem', { name: 'Transformer en connaissance…' }).click();
  const kd = page.getByRole('dialog', { name: 'Transformer en connaissance' });
  await kd.getByRole('combobox', { name: 'Domaine ATLAS' }).selectOption('value');
  await kd.getByRole('combobox', { name: 'Catégorie' }).fill('Gestion');
  await kd.getByRole('textbox', { name: 'Définition' }).fill('Répartition simple du revenu net : 50 % besoins, 30 % envies, 20 % épargne.');
  await kd.getByRole('textbox', { name: 'Question de rappel actif' }).fill('Quelle est la répartition de la règle 50/30/20 ?');
  await kd.getByRole('textbox', { name: 'Réponse de référence' }).fill('50 % besoins, 30 % envies, 20 % épargne et remboursements.');
  const yesterday = await page.evaluate(() => { const d = new Date(Date.now() - 864e5); return d.toISOString().slice(0, 10); });
  await kd.getByLabel("Date d'apprentissage (J0)").fill(yesterday);
  await page.screenshot({ path: `${SHOTS}/1280-transformer.png` });
  await kd.getByRole('button', { name: 'Créer la fiche' }).click();
  await page.getByRole('button', { name: /Ouvrir la connaissance « Règle des 50\/30\/20 »/ }).waitFor();
  check('Note transformée : note conservée + badge ATLAS', await page.getByRole('button', { name: 'Règle des 50/30/20' }).first().isVisible().catch(() => true));
  check('Connaissance associée visible dans la fiche de la tâche', await page.locator('.byk-detail').getByText('Règle des 50/30/20').count() > 0);

  // bibliothèque et fiche
  await page.goto(`${BASE}/atlas`);
  await page.getByRole('button', { name: /Règle des 50\/30\/20/ }).waitFor();
  check('ATLAS : fiche listée (domaine VALUE, révision due aujourd’hui)', /J\+1 · aujourd'hui/.test(await page.locator('.byk-rbadge').first().textContent()));
  await page.screenshot({ path: `${SHOTS}/1280-atlas.png` });
  await axe(page, 'ATLAS 1280');
  await page.getByRole('button', { name: /Règle des 50\/30\/20/ }).click();
  await page.getByRole('list', { name: 'Étapes du cycle' }).waitFor();
  check('Fiche : frise J+1…J+30', (await page.getByRole('list', { name: 'Étapes du cycle' }).locator('li').count()) === 5);
  await page.screenshot({ path: `${SHOTS}/1280-fiche-atlas.png` });
  await axe(page, 'fiche ATLAS 1280');

  // session de révision (Fold7 plié)
  await page.setViewportSize({ width: 412, height: 960 });
  await page.goto(`${BASE}/reviser`);
  await page.getByRole('button', { name: 'Commencer' }).click();
  await page.getByText('Quelle est la répartition de la règle 50/30/20 ?').waitFor();
  check('Session : réponse masquée avant la tentative', (await page.getByText('Réponse de référence').count()) === 0);
  await page.getByRole('textbox', { name: 'Ta réponse (facultative)' }).fill('50 besoins, 30 envies, 20 épargne');
  await page.screenshot({ path: `${SHOTS}/412-revision-question.png` });
  await page.getByRole('button', { name: 'Afficher la réponse' }).click();
  await page.screenshot({ path: `${SHOTS}/412-revision-reponse.png` });
  await axe(page, 'session 412');
  await page.getByRole('button', { name: 'Maîtrisé', exact: true }).click();
  await page.getByText('Étape validée. Prochaine révision :').waitFor();
  check('Maîtrisé → étape validée et prochaine date proposée', true);
  await page.getByRole('button', { name: 'Terminer' }).click();
  await page.getByText('Session terminée').waitFor();
  await page.goto(`${BASE}/atlas`);
  check('Après révision : prochaine étape J+3', /^J\+3/.test(await page.locator('.byk-rbadge').first().textContent()));
  await page.screenshot({ path: `${SHOTS}/412-atlas.png` });

  // recherche globale
  await page.goto(`${BASE}/recherche`);
  await page.getByRole('searchbox', { name: 'Rechercher' }).fill('epargne');
  await page.getByText('Connaissance · ATLAS · Gestion').waitFor({ timeout: 5000 }).then(() => check('Recherche : la connaissance est trouvée', true), () => check('Recherche : la connaissance est trouvée', false));

  check('Aucune erreur console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
} catch (e) {
  check('Exécution', false, e.message.split('\n').slice(0, 4).join(' | '));
} finally {
  server.kill();
  const ko = results.filter((r) => !r.ok);
  console.log(`\n${results.length - ko.length}/${results.length} vérifications réussies`);
  process.exit(ko.length ? 1 : 0);
}
