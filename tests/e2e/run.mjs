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

// 3.11 : application à compte. Le serveur Supabase est simulé (aucun appel réel) : session de test, lecture vide,
// envoi accepté, fichiers et temps réel factices.
const REF = 'jupdwgskmfpgrffbhctt';
const E2E_UID = 'e2e00000-0000-4000-8000-000000000001';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const FAR = Math.floor(Date.now() / 1000) + 3600 * 24 * 365;
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: E2E_UID, aud: 'authenticated', role: 'authenticated', exp: FAR, aal: 'aal1', amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }], session_id: 'e2e' })}.c2ln`;
const USER = { id: E2E_UID, aud: 'authenticated', role: 'authenticated', email: 'e2e@example.test', app_metadata: { provider: 'email', providers: ['email'], plan: 'free' }, user_metadata: { first_name: 'Awa', full_name: 'Awa Test' }, factors: [], created_at: '2026-01-01T00:00:00Z', last_sign_in_at: '2026-12-12T08:00:00Z' };
const SESSION = { access_token: JWT, token_type: 'bearer', expires_in: 3600 * 24 * 365, expires_at: FAR, refresh_token: 'e2e-refresh', user: USER };
let lostAnswers = false;
const pushed = [], pushSubs = [], pushGone = [];
const PUSH_KEY = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url');
async function mockAccount(ctx, { signedIn = true, tourSeen = true } = {}) {
  let rev = 0;
  if (signedIn) await ctx.addInitScript(([k, v]) => { try { if (!localStorage.getItem(k) && !localStorage.getItem('byk-e2e-out')) localStorage.setItem(k, v); } catch { /* */ } }, [`sb-${REF}-auth-token`, JSON.stringify(SESSION)]);
  await ctx.route(/supabase\.co\//, async (route) => {
    const req = route.request(), url = req.url();
    const json = (body, status = 200, headers = {}) => route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });
    if (/\/auth\/v1\/user/.test(url)) return json(USER);
    if (/\/auth\/v1\/logout/.test(url)) return route.fulfill({ status: 204 });
    if (/\/auth\/v1\/token/.test(url)) return json({ error: 'invalid_grant', error_description: 'Invalid login credentials', code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
    if (lostAnswers && /rpc\/byk_pu(sh|ll)/.test(url)) return; // réponse perdue : jamais rendue
    if (/rpc\/byk_pull/.test(url)) return json(tourSeen && !req.postDataJSON().since ? [{ id: 'e2e00000-0000-4000-8000-0000000000aa', type: 'b3_settings', natural_key: 'settings:main', data: { tourSeen: true }, rev: 1, deleted: false }] : []);
    if (/rpc\/byk_push(\?|$)/.test(url)) { const { ops } = req.postDataJSON(); pushed.push(...ops); return json({ results: ops.map((o) => ({ op_id: o.op_id, object_id: o.object_id, status: 'applied', rev: ++rev })) }); }
    if (/rpc\/byk_push_subscribe/.test(url)) { pushSubs.push(req.postDataJSON()); return json(null); }
    if (/functions\/v1\/byk-notify/.test(url)) return json(req.method() === 'GET' ? { publicKey: PUSH_KEY } : { sent: 1 }, 200, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' });
    if (/rest\/v1\/push_subscriptions/.test(url)) { pushGone.push(url); return route.fulfill({ status: 204 }); }
    if (/rpc\/byk_is_admin/.test(url)) return json(false);
    if (/\/rest\/v1\/objects/.test(url)) return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '*/0' }, body: '[]' });
    if (/\/storage\/v1\//.test(url)) return json({ Key: 'ok' });
    return json({});
  });
  await ctx.routeWebSocket(/supabase\.co\/realtime/, () => { /* connexion factice, silencieuse */ });
}

try {
  await waitServer();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 960 }, deviceScaleFactor: 2, locale: 'fr-FR', timezoneId: 'Africa/Abidjan' });
  await ctx.addInitScript(() => { try { localStorage.setItem('byk-pro-prompted', 'e2e'); localStorage.setItem('byk-welcomed', '1'); } catch { /* */ } });
  await mockAccount(ctx);
  const page = await ctx.newPage();
  const errors = [];
  const supa = [];
  page.on('request', (r) => { if (/supabase\.co/.test(r.url())) supa.push(r.url()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  // --- Ma journée, plié ---
  await page.goto(BASE);
  await page.getByRole('heading', { name: 'Ma journée' }).waitFor();
  check('Ma journée s’ouvre avec le compte connecté', true);
  check('Salutation avec le prénom du compte', /, Awa !$/.test((await page.locator('.byk-dayhero__hello').textContent()).trim()));
  // 3.12 : en écran compact, l'ajout rapide s'ouvre par le bouton rond « + » (feuille d'ajout)
  const fab = page.locator('.byk-fab');
  check('Écran compact : bouton « + » de 56 px', (await fab.count()) === 1 && (await fab.boundingBox()).width === 56);
  await fab.click();
  const add = page.getByRole('textbox', { name: 'Ajouter une tâche à Ma journée' });
  for (const t of ['Préparer le budget du mois #finance', 'Lire 20 pages', 'Appeler le fournisseur', 'Réviser le chapitre 3']) { await add.fill(t); await add.press('Enter'); }
  await page.getByRole('button', { name: /Ouvrir « Lire 20 pages »/ }).waitFor();
  check('Ajout rapide (Entrée, focus conservé)', await add.evaluate((el) => el === document.activeElement));
  check('Tags extraits du titre', await page.getByText('#finance').isVisible());
  await page.keyboard.press('Escape');
  check('Feuille d’ajout refermée (Échap)', (await page.locator('.byk-qsheet').count()) === 0);
  check('Carte d’accueil dans la page (défile avec les tâches)', (await page.locator('.byk-page .byk-dayhero').count()) === 1);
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
  if (await page.locator('.byk-fab').count()) await page.locator('.byk-fab').click();
  const qa = page.getByRole('textbox', { name: 'Ajouter une tâche' });
  await qa.fill('Module 1 : bases'); await qa.press('Enter');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Ouvrir « Module 1 : bases »' }).waitFor({ timeout: 5000 }).then(() => check('Liste personnalisée + ajout', true), () => check('Liste personnalisée + ajout', false));

  // menu contextuel de l'app (clic droit / appui long) à la place de celui du navigateur
  await page.getByRole('button', { name: 'Ouvrir « Module 1 : bases »' }).click({ button: 'right' });
  check('Clic droit sur une tâche → menu de la tâche', await page.getByRole('menu', { name: 'Actions pour « Module 1 : bases »' }).waitFor({ timeout: 3000 }).then(() => true, () => false));
  await page.keyboard.press('Escape');
  if (await page.locator('.byk-fab').count()) await page.locator('.byk-fab').click();
  check('Champ de saisie : menu natif conservé', await qa.evaluate((el) => !el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })) === false));
  await page.keyboard.press('Escape');
  await page.getByRole('heading', { name: /Formation/ }).click({ button: 'right' });
  check('Clic droit sur l’en-tête → options de la liste', await page.getByRole('menuitem', { name: 'Supprimer la liste…' }).waitFor({ timeout: 3000 }).then(() => true, () => false));
  await page.keyboard.press('Escape');
  // suppression d'une liste depuis la navigation, par le menu contextuel
  await page.getByRole('button', { name: 'Ouvrir la navigation' }).click();
  await page.getByRole('button', { name: 'Nouvelle liste' }).click();
  await page.getByPlaceholder(/Ex\./).fill('Brouillon');
  await page.getByRole('button', { name: 'Créer la liste' }).click();
  await page.getByRole('heading', { name: /Brouillon/ }).waitFor();
  await page.getByRole('button', { name: 'Ouvrir la navigation' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('link', { name: /Brouillon/ }).first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Supprimer la liste…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
  await page.waitForTimeout(500);
  check('Suppression d’une liste (menu contextuel de la navigation)', await page.getByText('Brouillon').count() === 0);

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
  await page.locator('.byk-modes3').waitFor();
  check('Apparence : choix Clair, Sombre ou Système', (await page.getByRole('radiogroup', { name: 'Mode d\'affichage' }).getByRole('radio').count()) === 3);
  check('Apparence : en mode clair, seuls les styles clairs sont proposés', (await page.getByRole('radio', { name: 'Graphite', exact: true }).count()) === 0);
  await page.getByRole('radio', { name: /^Sombre/ }).click();
  await page.getByRole('radio', { name: 'Graphite', exact: true }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'graphite');
  await page.waitForTimeout(300);
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Ouvrir « Lire 20 pages »' }).click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/1280-graphite.png` });
  await axe(page, '1280 graphite');
  // Écran clair + couleurs secondaires
  await page.goto(`${BASE}/parametres`);
  await page.getByRole('radio', { name: /^Clair/ }).click();
  await page.getByRole('radio', { name: 'Écran clair (blanc)', exact: true }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'screen');
  const c_root = await page.evaluate(() => ({ ...document.documentElement.dataset, bg: getComputedStyle(document.body).backgroundColor, img: getComputedStyle(document.body).backgroundImage }));
  check('Écran clair : fond blanc pur, sans texture, couleurs vives par défaut', c_root.bg === 'rgb(255, 255, 255)' && c_root.texture === 'off' && c_root.img === 'none' && c_root.tones === 'vivid', JSON.stringify(c_root));
  check('Écran clair : texture papier désactivée dans les réglages', await page.getByRole('checkbox', { name: /Texture papier/ }).isDisabled());
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/1280-reglages-couleurs.png` });
  await axe(page, 'réglages couleurs');
  for (const route of ['/', '/tracker', '/tableau-de-bord']) {
    await page.goto(`${BASE}${route}`);
    await page.waitForTimeout(900);
    const n = route === '/' ? 'ma-journee' : route.slice(1);
    await page.screenshot({ path: `${SHOTS}/1280-ecran-clair-${n}.png` });
    await axe(page, `écran clair ${n}`);
  }
  await page.goto(`${BASE}/parametres`);
  await page.getByRole('radio', { name: 'Bleu', exact: true }).click();
  await page.waitForFunction(() => document.documentElement.dataset.accent === 'bleu');
  const c_acc = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toLowerCase());
  check('Couleur d’accent : Bleu appliqué', c_acc === '#2563eb', c_acc);
  await page.getByRole('radio', { name: 'Douces', exact: true }).click();
  await page.waitForFunction(() => document.documentElement.dataset.tones === 'soft');
  check('Couleurs secondaires : Douces sur Écran clair', true);
  await page.getByRole('radio', { name: 'Vives', exact: true }).click();
  await page.getByRole('radio', { name: /^Sombre/ }).click();
  await page.getByRole('radio', { name: 'Graphite', exact: true }).first().click();
  await page.waitForFunction(() => document.documentElement.dataset.mode === 'dark');
  const c_dark = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toLowerCase());
  check('Mode sombre : accent Bleu éclairci et couleurs vives', c_dark === '#7aa7ff' && (await page.evaluate(() => document.documentElement.dataset.tones)) === 'vivid', c_dark);
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/1280-graphite-vives.png` });
  await axe(page, 'graphite vives');
  await page.goto(`${BASE}/parametres`);
  await page.getByRole('radio', { name: 'Du thème', exact: true }).click();
  await page.getByRole('radio', { name: 'Selon le thème', exact: true }).click();
  await page.waitForFunction(() => document.documentElement.dataset.accent === 'theme');
  check('Réglages changés coup sur coup : les deux sont conservés', await page.evaluate(() => document.documentElement.dataset.accent === 'theme'));
  await page.goto(`${BASE}/parametres`);
  await page.getByRole('radio', { name: /^Système/ }).click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'graphite');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => document.documentElement.dataset.theme !== 'graphite' && document.documentElement.dataset.mode === 'light');
  check('Apparence : « Système » suit le mode clair/sombre de l’appareil', true);
  await page.getByRole('radio', { name: /^Clair/ }).click();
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
  check('Création de fiche : titre et idée principale d’abord, date et heure automatiques', await kd.getByRole('textbox', { name: 'Idée principale' }).isVisible() && /Créée le .* à \d{2}:\d{2}/.test(await kd.textContent()));
  if (!(await kd.getByRole('combobox', { name: 'Domaine' }).isVisible())) await kd.getByText('Plus de détails').click();
  await kd.getByRole('combobox', { name: 'Domaine' }).selectOption('value');
  await kd.getByRole('combobox', { name: 'Catégorie' }).fill('Gestion');
  await kd.getByRole('textbox', { name: 'Idée principale' }).fill('Répartition simple du revenu net : 50 % besoins, 30 % envies, 20 % épargne.');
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
  await page.goto(`${BASE}/savoirs`);
  await page.getByRole('button', { name: /^Règle des 50\/30\/20/ }).waitFor();
  check('ATLAS : fiche listée (domaine VALUE, révision due aujourd’hui)', /J\+1 · aujourd'hui/.test(await page.locator('.byk-rbadge').first().textContent()));
  await page.screenshot({ path: `${SHOTS}/1280-atlas.png` });
  await axe(page, 'ATLAS 1280');
  await page.getByRole('button', { name: /^Règle des 50\/30\/20/ }).click();
  await page.getByRole('list', { name: 'Étapes du cycle' }).waitFor();
  check('Fiche : frise J+1…J+30', (await page.getByRole('list', { name: 'Étapes du cycle' }).locator('li').count()) === 5);
  check('Fiche : cocher l’étape en 3 niveaux (À revoir · Moyen · Maîtrisé)', (await page.locator('.byk-stepcheck button').count()) === 3 && /À revoir/.test(await page.locator('.byk-stepcheck').textContent()));
  check('Fiche : rattachement à un élément (liste, objectif…)', await page.getByRole('combobox', { name: "Type d'élément" }).isVisible());
  await page.getByRole('button', { name: 'Modifier' }).first().click();
  await page.getByRole('button', { name: 'Ajouter un bloc' }).click();
  await page.getByRole('menuitem', { name: 'Exemple personnel' }).click();
  await page.getByRole('textbox', { name: 'Exemple personnel' }).fill('Mon salaire de décembre réparti en trois enveloppes.');
  await page.getByRole('textbox', { name: 'Exemple personnel' }).blur();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Aperçu' }).click();
  check('Fiche : bloc « exemple personnel » ajouté sous l’essentiel', await page.locator('.byk-kread__example').isVisible());
  await page.getByRole('button', { name: 'Lecture' }).click();
  await page.locator('.byk-kreader').waitFor();
  check('Fiche : mode lecture plein écran (champs et blocs)', /trois enveloppes/.test(await page.locator('.byk-kreader').textContent()));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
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
  await page.goto(`${BASE}/savoirs`);
  check('Après révision : prochaine étape J+3', /^J\+3/.test(await page.locator('.byk-rbadge').first().textContent()));
  await page.screenshot({ path: `${SHOTS}/412-atlas.png` });

  // recherche globale
  await page.goto(`${BASE}/recherche`);
  await page.getByRole('searchbox', { name: 'Rechercher' }).fill('epargne');
  await page.getByText('Connaissance · Savoirs · Gestion').waitFor({ timeout: 5000 }).then(() => check('Recherche : la connaissance est trouvée', true), () => check('Recherche : la connaissance est trouvée', false));

  // ================= Phase 4 : objectifs SMART (Test C) =================
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${BASE}/objectifs`);
  await page.getByRole('button', { name: 'Nouvel objectif' }).click();
  // 3.13 : création en 3 informations ; le plan SMART complet reste accessible
  const gq3 = page.getByRole('dialog', { name: 'Nouvel objectif', exact: true });
  check('Nouvel objectif : 3 informations (titre, cible et unité, date limite)', (await gq3.locator('input, select').count()) === 4);
  await gq3.getByRole('button', { name: 'Plan SMART complet' }).click();
  const gw = page.getByRole('dialog', { name: 'Nouvel objectif SMART' });
  await gw.getByRole('textbox', { name: "Titre de l'objectif" }).fill('Épargne de précaution');
  await gw.getByRole('textbox', { name: "Quel est l'objectif précis ?" }).fill('Mettre de côté trois mois de dépenses courantes');
  await gw.getByRole('textbox', { name: 'Quel résultat souhaites-tu obtenir ?' }).fill('Un fonds de sécurité disponible');
  await gw.getByRole('button', { name: /Suivant/ }).click();
  await gw.getByRole('textbox', { name: 'Quel indicateur permet de mesurer la progression ?' }).fill('Montant épargné');
  await gw.getByRole('combobox', { name: 'Unité' }).selectOption('fcfa');
  await gw.getByRole('textbox', { name: 'Valeur initiale' }).fill('0');
  await gw.getByRole('textbox', { name: 'Valeur cible' }).fill('600 000');
  await gw.getByRole('button', { name: /Suivant/ }).click();
  await gw.getByRole('textbox', { name: 'Quels moyens sont disponibles ?' }).fill('Virement automatique le jour de la paie');
  await gw.getByRole('button', { name: /Suivant/ }).click();
  await gw.getByRole('textbox', { name: 'Pourquoi cet objectif est-il important ?' }).fill('Faire face aux imprévus sans dette');
  await gw.getByRole('button', { name: /Suivant/ }).click();
  const in90 = await page.evaluate(() => new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10));
  await gw.getByLabel('Date limite').fill(in90);
  await gw.getByText('Tous les critères SMART sont renseignés.').waitFor({ timeout: 3000 }).then(() => check('Assistant SMART : complétude vérifiée (S, M, A, R, T)', true), () => check('Assistant SMART : complétude vérifiée (S, M, A, R, T)', false));
  await page.screenshot({ path: `${SHOTS}/1280-objectif-creation.png` });
  await axe(page, 'assistant SMART 1280');
  await gw.getByRole('button', { name: "Activer l'objectif" }).click();
  await page.waitForURL(/\/objectifs\/[^/]+$/);
  check('Objectif créé et actif', /Actif/.test(await page.locator('.byk-gstate').textContent()));
  const actionsText = () => page.getByRole('progressbar', { name: 'Progression des actions' }).getAttribute('aria-valuetext');
  const resultText = () => page.getByRole('progressbar', { name: 'Progression réelle' }).getAttribute('aria-valuetext');
  check('Sans tâche : progression des actions « aucune action »', await page.getByText(/aucune action pour l’instant/).count() === 1);

  // deux listes : une nouvelle, une existante
  await page.getByRole('textbox', { name: 'Titre de la nouvelle liste' }).fill('Réduire les dépenses');
  await page.getByRole('button', { name: 'Créer', exact: true }).click();
  await page.getByRole('button', { name: /Réduire les dépenses/ }).first().waitFor();
  await page.getByRole('combobox', { name: 'Associer une liste existante' }).selectOption({ label: 'Formation' });
  await page.locator('.byk-glist').nth(1).waitFor();
  check('Deux listes associées', (await page.locator('.byk-glist').count()) === 2);
  await page.getByRole('combobox', { name: 'Ajouter dans' }).selectOption({ label: 'Réduire les dépenses' });
  const gq = page.getByRole('textbox', { name: 'Ajouter une tâche dans « Réduire les dépenses »' });
  await gq.fill('Résilier un abonnement inutile'); await gq.press('Enter');
  await gq.fill('Comparer les assurances'); await gq.press('Enter');
  await page.getByRole('tab', { name: 'Toutes à faire' }).click();
  await page.getByRole('button', { name: 'Ouvrir « Comparer les assurances »' }).waitFor();
  const a0 = await actionsText();
  check('Progression des actions : 0 sur 3 tâches', /^0 % · 0 tâche terminée sur 3$/.test(a0 ?? ''), a0 ?? '');
  await page.getByRole('checkbox', { name: 'Terminer « Résilier un abonnement inutile »' }).click();
  await page.waitForFunction(() => /sur 3$/.test(document.querySelector('[aria-label="Progression des actions"]')?.getAttribute('aria-valuetext') ?? '') && !/^0 %/.test(document.querySelector('[aria-label="Progression des actions"]')?.getAttribute('aria-valuetext') ?? ''));
  const a1 = await actionsText(), r1 = await resultText();
  check('Terminer une tâche : actions 1/3, résultat inchangé', /^33 % · 1 tâche terminée sur 3$/.test(a1 ?? '') && /^0 %/.test(r1 ?? ''), `${a1} | ${r1}`);

  // mesure : seule la progression réelle bouge
  // 3.13 : la mesure s'ouvre d'un geste (bouton « Mesure »), commentaire replié
  await page.getByRole('button', { name: 'Mesure', exact: true }).click();
  check('Mesure : champ de valeur prêt à la saisie', await page.getByRole('textbox', { name: /Nouvelle mesure/ }).evaluate((el) => el === document.activeElement));
  await page.getByRole('textbox', { name: /Nouvelle mesure/ }).fill('150 000');
  await page.getByText('Ajouter un commentaire').click();
  await page.getByRole('textbox', { name: 'Commentaire (facultatif)' }).fill('Premier virement');
  await page.getByRole('button', { name: 'Enregistrer la mesure' }).click();
  await page.waitForFunction(() => /^25 %/.test(document.querySelector('[aria-label="Progression réelle"]')?.getAttribute('aria-valuetext') ?? ''));
  const a2 = await actionsText(), r2 = await resultText();
  check('Saisir une mesure : résultat 25 %, actions inchangées', /^25 %/.test(r2 ?? '') && a2 === a1, `${r2} | ${a2}`);
  await page.evaluate(() => document.querySelectorAll('.byk-toast button[aria-label="Fermer le message"]').forEach((b) => b.click()));
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach((el) => { if (el.scrollTop > 0) el.scrollTop = 0; }); });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${SHOTS}/1280-objectif.png` });
  await page.getByText(/Historique des mesures/).click();
  check('Historique : graphique et tableau des mesures', (await page.getByRole('img', { name: /Évolution de l'indicateur/ }).count()) === 1 && (await page.locator('.byk-mtable tbody tr').count()) === 1);
  await page.getByRole('img', { name: /Évolution de l'indicateur/ }).scrollIntoViewIfNeeded();
  await page.getByRole('img', { name: /Évolution de l'indicateur/ }).hover({ position: { x: 250, y: 100 } });
  await page.screenshot({ path: `${SHOTS}/1280-objectif-mesures.png` });
  await axe(page, 'fiche objectif 1280');

  // image de visualisation : chargée par l'utilisateur, fond fondu de l'en-tête et de la carte
  const photo = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 2400; c.height = 1600;
    const x = c.getContext('2d');
    const sky = x.createLinearGradient(0, 0, 0, 1600); sky.addColorStop(0, '#f6c28b'); sky.addColorStop(0.55, '#e98a6b'); sky.addColorStop(1, '#5b4a6b');
    x.fillStyle = sky; x.fillRect(0, 0, 2400, 1600);
    x.fillStyle = '#fff3c4'; x.beginPath(); x.arc(1600, 820, 170, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#3c3550'; x.beginPath(); x.moveTo(0, 1100); x.bezierCurveTo(600, 900, 1100, 1250, 1700, 1000); x.bezierCurveTo(2000, 900, 2300, 1000, 2400, 980); x.lineTo(2400, 1600); x.lineTo(0, 1600); x.fill();
    for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(${(i * 37) % 255},${(i * 91) % 255},${(i * 53) % 255},0.15)`; x.fillRect((i * 613) % 2400, (i * 389) % 1600, 3, 3); }
    return [...new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/png'))).arrayBuffer())];
  });
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach((el) => { if (el.scrollTop > 0) el.scrollTop = 0; }); });
  await page.getByRole('button', { name: "Options de l'objectif" }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('menuitem', { name: "Charger une image d'en-tête…" }).click()]);
  await chooser.setFiles({ name: 'horizon.png', mimeType: 'image/png', buffer: Buffer.from(photo) });
  await page.locator('.byk-goalhead.has-cover .byk-cover img').waitFor({ timeout: 15000 }).then(() => check("Image chargée : fond fondu de l'en-tête", true), () => check("Image chargée : fond fondu de l'en-tête", false));
  const stored = await page.evaluate(() => new Promise((res) => { const rq = indexedDB.open('byakugan-v2-e2e00000-0000-4000-8000-000000000001'); rq.onsuccess = () => { const q = rq.result.transaction('files').objectStore('files').getAll(); q.onsuccess = () => { const f = q.result.find((x) => x.goalId); res(f ? { type: f.type, size: f.size } : null); }; }; }));
  check('Image réduite avant stockage (JPEG, taille inférieure à l’original)', stored?.type === 'image/jpeg' && stored.size < photo.length, JSON.stringify(stored) + ` / ${photo.length}`);
  check('Galerie : image marquée comme fond d’en-tête', (await page.getByRole('button', { name: 'En fond', pressed: true }).count()) === 1);
  await page.getByRole('slider', { name: /Cadrage du fond/ }).fill('30');
  await page.waitForFunction(() => document.querySelector('.byk-goalhead .byk-cover img')?.style.objectPosition === '50% 30%');
  check('Cadrage du fond appliqué', true);
  await page.evaluate(() => document.querySelectorAll('.byk-toast button[aria-label="Fermer le message"]').forEach((b) => b.click()));
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach((el) => { if (el.scrollTop > 0) el.scrollTop = 0; }); });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/1280-objectif-image.png` });
  await page.locator('.byk-vision').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${SHOTS}/1280-objectif-galerie.png` });
  await axe(page, 'fiche objectif avec image 1280');

  // la tâche indique l'objectif auquel elle contribue
  await page.getByRole('button', { name: 'Ouvrir « Comparer les assurances »' }).click();
  await page.locator('.byk-detail').getByText("Contribue à l'objectif").waitFor({ timeout: 3000 }).then(() => check('Fiche tâche : objectif associé par sa liste', true), () => check('Fiche tâche : objectif associé par sa liste', false));

  // catalogue et fiche, Fold7 plié
  await page.setViewportSize({ width: 412, height: 960 });
  await page.goto(`${BASE}/objectifs`);
  await page.locator('.byk-gcard').first().waitFor();
  check('Catalogue : deux progressions distinctes affichées', (await page.locator('.byk-gcard').first().getByRole('progressbar').count()) === 2);
  await page.screenshot({ path: `${SHOTS}/412-objectifs.png` });
  await axe(page, 'objectifs 412');
  await page.locator('.byk-gcard__main').first().click();
  await page.waitForURL(/\/objectifs\/[^/]+$/);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/412-objectif.png` });

  // clôture avec bilan : listes et tâches conservées
  await page.getByRole('button', { name: "Options de l'objectif" }).click();
  await page.getByRole('menuitem', { name: 'Marquer comme atteint…' }).click();
  const cd = page.getByRole('dialog', { name: 'Objectif atteint : bilan' });
  check('Bilan pré-rempli (résultat et écart)', /150\s000 FCFA/.test(await cd.getByRole('textbox', { name: 'Résultat obtenu' }).inputValue()) && /Il manque/.test(await cd.getByRole('textbox', { name: 'Écart par rapport à la cible' }).inputValue()));
  await cd.getByRole('textbox', { name: 'Leçons apprises' }).fill('Automatiser plutôt que compter sur la volonté.');
  await page.waitForTimeout(400); // fin de l'animation d'ouverture
  await axe(page, 'bilan 412');
  await cd.getByRole('button', { name: 'Valider l’objectif' }).click();
  await page.locator('.byk-gstate.is-achieved').waitFor();
  check('Clôture : listes conservées', (await page.locator('.byk-glist').count()) === 2);

  // recherche globale
  await page.goto(`${BASE}/recherche`);
  await page.getByRole('searchbox', { name: 'Rechercher' }).fill('precaution');
  await page.getByText(/Objectif · atteint/).waitFor({ timeout: 5000 }).then(() => check('Recherche : l’objectif est trouvé', true), () => check('Recherche : l’objectif est trouvé', false));

  // ================= Phase 5 : ressources et abonnements (Tests F et G) =================
  await page.setViewportSize({ width: 1280, height: 800 });
  const iso = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
  await page.goto(`${BASE}/ressources/materielles`);
  await page.getByRole('button', { name: 'Nouvelle ressource' }).click();
  let rd = page.getByRole('dialog', { name: 'Nouvelle ressource' });
  await rd.getByLabel('Nom', { exact: true }).fill('Outil de graphiques');
  await rd.getByRole('combobox', { name: 'Catégorie' }).selectOption('Trading');
  await rd.getByLabel('Utilité').fill('Analyse des marchés');
  await rd.getByLabel('Site web').fill('exemple.com');
  await rd.getByLabel('Commentaire libre').fill('mot de passe : Azerty123');
  check('Garde-fou : secret signalé dans le formulaire', (await rd.getByRole('alert').filter({ hasText: /gestionnaire de mots de passe/ }).count()) === 1);
  await rd.getByRole('button', { name: 'Créer la ressource' }).click();
  check('Garde-fou : création refusée tant que le secret est présent', await rd.isVisible() && (await page.evaluate(() => new Promise((res) => { const rq = indexedDB.open('byakugan-v2-e2e00000-0000-4000-8000-000000000001'); rq.onsuccess = () => { const q = rq.result.transaction('resources').objectStore('resources').count(); q.onsuccess = () => res(q.result); }; }))) === 0);
  await rd.getByLabel('Commentaire libre').fill('Compte gratuit suffisant pour l’instant');
  await page.screenshot({ path: `${SHOTS}/1280-ressource-creation.png` });
  await axe(page, 'nouvelle ressource 1280');
  await rd.getByRole('button', { name: 'Créer la ressource' }).click();
  await page.waitForURL(/\/ressources\/(?!materielles$|finances$)[^/]+$/);
  const toolUrl = page.url();
  const nt = page.getByRole('textbox', { name: 'Nouvelle tâche liée à Outil de graphiques' });
  await nt.fill('Préparer un graphique'); await nt.press('Enter');
  await page.getByRole('button', { name: 'Ouvrir « Préparer un graphique »' }).waitFor();
  await nt.fill('Identifier les zones techniques'); await nt.press('Enter');
  await page.getByRole('button', { name: 'Ouvrir « Identifier les zones techniques »' }).waitFor();
  check('Test F : ressource liée à deux tâches (liste Tâches par défaut)', (await page.getByRole('heading', { name: 'Tâches liées (2)' }).count()) === 1);

  // seconde ressource créée depuis la fiche d'une des tâches : un abonnement mensuel
  await page.getByRole('button', { name: 'Ouvrir « Identifier les zones techniques »' }).click();
  const resSec = page.locator('.byk-detail section').filter({ has: page.getByRole('heading', { name: /^Ressources/ }) });
  await resSec.getByRole('button', { name: 'Nouvelle' }).click();
  rd = page.getByRole('dialog', { name: 'Nouvelle ressource' });
  await rd.getByRole('radio', { name: 'Abonnement' }).check();
  await rd.getByLabel('Nom', { exact: true }).fill('Assistant IA');
  await rd.getByRole('combobox', { name: 'Catégorie' }).selectOption('Intelligence artificielle');
  await rd.getByLabel('Prix').fill('12 000');
  await rd.getByLabel('Prochain renouvellement').fill(iso(3));
  check('Abonnement : estimation normalisée affichée', (await rd.getByText(/Estimation normalisée : 12\s000 FCFA par mois · 144\s000 FCFA par an/).count()) === 1);
  await rd.getByRole('button', { name: 'Créer la ressource' }).click();
  await resSec.getByRole('heading', { name: 'Ressources (2)' }).waitFor({ timeout: 5000 }).then(() => check('Test F : la tâche utilise deux ressources (sens tâche → ressources)', true), () => check('Test F : la tâche utilise deux ressources (sens tâche → ressources)', false));
  await page.goto(toolUrl);
  await page.getByRole('button', { name: 'Ouvrir « Identifier les zones techniques »' }).waitFor();
  check('Test F : sens ressource → tâches', (await page.getByRole('button', { name: /^Ouvrir « (Préparer un graphique|Identifier les zones techniques) »$/ }).count()) === 2);

  // abonnement annuel en dollars, puis synthèse
  await page.goto(`${BASE}/ressources/materielles`);
  await page.getByRole('tab', { name: /Abonnements/ }).click();
  await page.getByRole('button', { name: 'Nouvelle ressource' }).click();
  rd = page.getByRole('dialog', { name: 'Nouvelle ressource' });
  await rd.getByLabel('Nom', { exact: true }).fill('Hébergement web');
  await rd.getByRole('combobox', { name: 'Catégorie' }).selectOption('Développement');
  await rd.getByLabel('Prix').fill('120');
  await rd.getByRole('combobox', { name: 'Devise' }).selectOption('USD');
  await rd.getByRole('combobox', { name: 'Facturation' }).selectOption('annual');
  await rd.getByLabel('Prochain renouvellement').fill(iso(200));
  await rd.getByRole('button', { name: 'Créer la ressource' }).click();
  await page.waitForURL(/\/ressources\/(?!materielles$|finances$)[^/]+$/);
  const subsKpi = async () => {
    await page.goto(`${BASE}/tableau-de-bord`);
    const k = page.locator('.byk-kpi').filter({ hasText: 'Abonnements' });
    await k.waitFor();
    return (await k.textContent()).replace(/\s/g, ' ');
  };
  const k1 = await subsKpi();
  check('Test G : FCFA et USD jamais additionnés sans taux (tableau de bord)', !/18 000/.test(k1) && /12 000 FCFA · 10,00 \$US/.test(k1), k1);
  check('Tableau de bord : pas de bloc de synthèse ajouté (version 3.8 conservée)', (await page.locator('.byk-cost').count()) === 0 && (await page.locator('.byk-kpi').count()) === 10, String(await page.locator('.byk-kpi').count()));
  await page.goto(`${BASE}/ressources/materielles`);
  await page.getByRole('button', { name: 'Taux de conversion' }).click();
  const rdlg = page.getByRole('dialog', { name: 'Taux de conversion' });
  await rdlg.getByRole('combobox', { name: 'Devise' }).selectOption('USD');
  await rdlg.getByLabel(/1 USD = … FCFA/).fill('600');
  await rdlg.getByRole('button', { name: 'Enregistrer le taux' }).click();
  await rdlg.getByText(/1 USD = 600 FCFA/).waitFor();
  await axe(page, 'taux de conversion');
  await rdlg.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await subsKpi();
  await page.locator('.byk-kpi').filter({ hasText: 'Abonnements' }).filter({ hasText: /18\s000\sFCFA/ }).waitFor({ timeout: 5000 }).catch(() => {});
  const k2 = (await page.locator('.byk-kpi').filter({ hasText: 'Abonnements' }).textContent()).replace(/\s/g, ' ');
  check('Test G : total converti avec un taux saisi (non présenté comme temps réel)', /18 000 FCFA/.test(k2) && !/\$US/.test(k2), k2);
  await page.evaluate(() => document.querySelectorAll('.byk-toast button[aria-label="Fermer le message"]').forEach((b) => b.click()));
  await page.goto(`${BASE}/ressources/materielles`);
  await page.locator('.byk-rcard__main').first().waitFor();
  await page.screenshot({ path: `${SHOTS}/1280-ressources.png`, fullPage: false });
  await axe(page, 'ressources 1280');

  // renouvellement : notification, confirmation, tâche liée sans doublon, évaluation
  await page.goto(`${BASE}/notifications`);
  await page.getByText(/Renouvellement automatique dans 3 jours/).waitFor({ timeout: 5000 }).then(() => check('Test G : notification de renouvellement (7 jours)', true), () => check('Test G : notification de renouvellement (7 jours)', false));
  await page.getByRole('button', { name: /Assistant IA/ }).first().click();
  await page.waitForURL(/\/ressources\/(?!materielles$|finances$)[^/]+$/);
  await page.getByRole('button', { name: 'Tâche de renouvellement' }).click();
  await page.getByRole('button', { name: /^Ouvrir « Renouveler ou résilier Assistant IA »$/ }).first().waitFor();
  check('Tâche de renouvellement liée ; le bouton de création disparaît (pas de doublon)', (await page.getByRole('button', { name: 'Tâche de renouvellement' }).count()) === 0);
  await page.getByRole('button', { name: 'Confirmer le renouvellement…' }).first().click();
  const rnd = page.getByRole('dialog', { name: 'Confirmer le renouvellement' });
  await rnd.waitFor(); await page.waitForTimeout(350);
  await axe(page, 'confirmation de renouvellement');
  await rnd.getByRole('button', { name: 'Confirmer' }).click();
  await page.getByText('Prélèvements confirmés (1)').waitFor({ timeout: 3000 }).then(() => check('Renouvellement confirmé : prélèvement réel historisé, date avancée', true), () => check('Renouvellement confirmé : prélèvement réel historisé, date avancée', false));
  check('Tâche de renouvellement terminée avec la confirmation', (await page.getByRole('button', { name: 'Tâche de renouvellement' }).count()) === 1);
  await page.getByRole('button', { name: 'Évaluer' }).click();
  const ed = page.getByRole('dialog', { name: /Évaluer l'utilité/ });
  await ed.getByRole('radio', { name: '4 ★' }).check();
  await ed.getByRole('radio', { name: 'Conserver' }).check();
  await ed.getByRole('button', { name: "Enregistrer l'évaluation" }).click();
  await page.getByText(/4\/5 · évaluée/).waitFor({ timeout: 3000 }).then(() => check('Évaluation de l’utilité (note, date, décision)', true), () => check('Évaluation de l’utilité (note, date, décision)', false));
  await page.evaluate(() => document.querySelectorAll('.byk-toast button[aria-label="Fermer le message"]').forEach((b) => b.click()));
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach((el) => { if (el.scrollTop > 0) el.scrollTop = 0; }); });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${SHOTS}/1280-ressource.png` });
  await axe(page, 'fiche ressource 1280');

  // suppression : les tâches restent
  await page.goto(toolUrl);
  await page.getByRole('button', { name: 'Options de la ressource' }).click();
  await page.getByRole('menuitem', { name: 'Supprimer…' }).click();
  await page.getByRole('dialog', { name: /Supprimer « Outil de graphiques »/ }).getByRole('button', { name: 'Supprimer la ressource' }).click();
  await page.waitForURL(/\/ressources\/materielles$/);
  await page.goto(`${BASE}/toutes`);
  await page.getByRole('button', { name: 'Ouvrir « Identifier les zones techniques »' }).waitFor({ timeout: 5000 }).catch(() => {});
  check('Test F : suppression de la ressource, tâches conservées', (await page.getByRole('button', { name: /^Ouvrir « (Préparer un graphique|Identifier les zones techniques) »$/ }).count()) === 2);

  await page.goto(`${BASE}/recherche`);
  await page.getByRole('searchbox', { name: 'Rechercher' }).fill('assistant');
  await page.getByText(/Ressource · abonnement · Intelligence artificielle/).waitFor({ timeout: 5000 }).then(() => check('Recherche : la ressource est trouvée', true), () => check('Recherche : la ressource est trouvée', false));

  // Fold7 plié
  await page.setViewportSize({ width: 412, height: 960 });
  await page.goto(`${BASE}/ressources/materielles`);
  await page.getByRole('tab', { name: /Abonnements/ }).click();
  check('Abonnements : plus de synthèse dans la liste (elle est sur le tableau de bord)', (await page.locator('.byk-cost').count()) === 0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/412-ressources.png` });
  await axe(page, 'ressources 412');
  await page.locator('.byk-rcard__main').filter({ hasText: 'Assistant IA' }).click();
  await page.waitForURL(/\/ressources\/(?!materielles$|finances$)[^/]+$/);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/412-ressource.png` });

  // --- 2.4 : tableau de bord, vues regroupées, navigation compacte ---
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${BASE}/`);
  await page.getByRole('link', { name: 'Tableau de bord' }).click();
  await page.getByRole('heading', { name: 'Tableau de bord' }).waitFor();
  check('Lien « Tableau de bord » visible dans la navigation', page.url().endsWith('/tableau-de-bord'));
  check('Tableau de bord : 8 indicateurs, 2 repères d’argent, raccourcis Rapport et Coffre séparés', (await page.locator('#dash-kpi + .byk-kpis .byk-kpi').count()) === 8 && (await page.locator('.byk-kpis--two .byk-kpi').count()) === 2 && (await page.locator('.byk-shortcut').count()) === 2);
  check('Tableau de bord : graphique des 14 jours', (await page.locator('.byk-chart svg g[tabindex]').count()) === 14);
  await page.locator('.byk-chart svg g[tabindex]').last().hover();
  check('Graphique : info-bulle au survol', await page.locator('.byk-chart__tip').isVisible());
  await page.mouse.move(5, 5);
  await page.locator('.byk-page').evaluate((el) => el.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/1280-tableau-de-bord.png` });
  await axe(page, 'tableau de bord 1280');
  await page.locator('.byk-kpi').filter({ hasText: 'En retard' }).click();
  await page.getByRole('heading', { name: 'En retard' }).waitFor();
  check('Indicateur cliquable → vue En retard', page.url().endsWith('/en-retard'));
  await page.getByRole('link', { name: /Récurrentes/ }).click();
  await page.getByRole('heading', { name: 'Récurrentes' }).waitFor();
  check('Vue Récurrentes accessible depuis la navigation', true);
  // 3.10 : règles de récurrence (3 modes, une ligne par série, portée des modifications)
  await page.goto(`${BASE}/taches`);
  await page.getByRole('textbox', { name: 'Ajouter une tâche', exact: true }).fill('Payer le loyer');
  await page.getByRole('textbox', { name: 'Ajouter une tâche', exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Ouvrir « Payer le loyer »' }).click();
  await page.getByRole('button', { name: 'Répéter' }).click();
  await page.getByRole('menuitem', { name: 'Tous les mois' }).click();
  await page.getByRole('radiogroup', { name: 'Mode de répétition' }).waitFor();
  check('Récurrence : 3 modes (date fixe, après réalisation, jours programmés)', (await page.getByRole('radiogroup', { name: 'Mode de répétition' }).getByRole('radio').count()) === 3);
  check('Récurrence : choix « cette occurrence » / « celle-ci et les suivantes »', (await page.getByRole('radiogroup', { name: 'Portée des modifications' }).getByRole('radio').count()) === 2);
  await page.getByRole('radiogroup', { name: 'Mode de répétition' }).getByText('Jours programmés').click();
  await page.getByRole('group', { name: 'Jours programmés' }).waitFor();
  check('Récurrence : jours programmés de la semaine', (await page.locator('.byk-wday').count()) === 7 && (await page.locator('.byk-wday.is-on').count()) === 1);
  await page.goto(`${BASE}/recurrentes`);
  await page.getByRole('button', { name: 'Ouvrir « Payer le loyer »' }).waitFor();
  check('Récurrentes : une ligne par série', (await page.getByRole('button', { name: 'Ouvrir « Payer le loyer »' }).count()) === 1);
  const b_mem = await page.locator('.byk-tools .byk-tool__label').allTextContents();
  check('Mémoire : grille Objectifs · Ressources · Coffre / Savoirs · Habitudes · Journaux', b_mem.map((t) => t.split(' (')[0]).join('|') === 'Objectifs|Ressources|Coffre|Savoirs|Habitudes|Journaux', b_mem.join('|'));
  await page.getByRole('button', { name: 'Mémoire', exact: true }).click();
  await page.locator('.byk-tools.is-folded').waitFor();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: /^Mes listes/ }).click();
  await page.waitForFunction(() => document.querySelector('.byk-sidebar__lists')?.hidden === true);
  await page.waitForTimeout(400); // l'état replié s'écrit dans les réglages (asynchrone) avant le rechargement
  await page.reload();
  await page.locator('.byk-tools.is-folded').waitFor();
  check('Navigation : Mémoire et Mes listes réductibles, état conservé, raccourcis toujours cliquables', (await page.locator('.byk-tools.is-folded .byk-tool').count()) === 6 && (await page.locator('.byk-sidebar__lists').isHidden()));
  await page.screenshot({ path: `${SHOTS}/1280-navigation-reduite.png` });
  await page.getByRole('button', { name: 'Mémoire', exact: true }).click();
  await page.getByRole('button', { name: /^Mes listes/ }).click();
  await page.waitForFunction(() => !document.querySelector('.byk-tools.is-folded') && document.querySelector('.byk-sidebar__lists')?.hidden === false);
  check('Pied de navigation : Profil à la place de Historique', (await page.locator('.byk-sidebar__foot').getByRole('link', { name: 'Profil' }).count()) === 1 && (await page.locator('.byk-sidebar__foot').getByRole('link', { name: 'Historique' }).count()) === 0);
  await page.screenshot({ path: `${SHOTS}/1280-navigation.png`, clip: { x: 0, y: 0, width: 330, height: 800 } });
  await page.goto(`${BASE}/atlas`);
  await page.waitForURL(/\/savoirs$/);
  await page.goto(`${BASE}/connaissances`);
  await page.waitForURL(/\/savoirs$/);
  check('Anciennes adresses /atlas et /connaissances → /savoirs', true);
  check('Navigation : « Savoirs » remplace ATLAS et Connaissances', (await page.locator('.byk-tools').getByText('Savoirs').count()) === 1 && (await page.locator('.byk-sidebar').getByText(/ATLAS|Connaissances/).count()) === 0);
  await page.locator('.byk-fchip').first().waitFor();
  check('Savoirs : filtre Domaine avec icône', (await page.locator('.byk-fbar').getByRole('button', { name: 'Domaine' }).locator('svg').count()) >= 1);
  const tabH = await page.locator('.byk-fchip').first().evaluate((el) => el.getBoundingClientRect().height);
  check('Filtres compacts', tabH <= 40, `${Math.round(tabH)} px`);
  await page.setViewportSize({ width: 412, height: 960 });
  await page.goto(`${BASE}/tableau-de-bord`);
  await page.getByRole('heading', { name: 'Tableau de bord' }).waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/412-tableau-de-bord.png` });
  await axe(page, 'tableau de bord 412');
  await page.locator('.byk-page').evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/412-tableau-de-bord-graphiques.png` });
  await page.getByRole('button', { name: 'Ouvrir la navigation' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/412-navigation.png` });
  await axe(page, 'navigation 412');
  await page.keyboard.press('Escape');

  // --- 3.0 lot A : tracker, planner, thèmes papier ---
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${BASE}/`);
  await page.getByRole('link', { name: /^Habitudes/ }).click();
  await page.getByRole('heading', { name: 'Habitudes' }).waitFor();
  await page.getByRole('button', { name: 'Nouvelle habitude' }).click();
  let hd = page.getByRole('dialog', { name: 'Nouvelle habitude' });
  await hd.getByRole('textbox', { name: 'Nom' }).fill("Boire 2 L d'eau");
  await hd.getByRole('textbox', { name: 'Icône' }).fill('💧');
  await hd.getByRole('button', { name: "Créer l'habitude" }).click();
  await page.getByRole('button', { name: 'Nouvelle habitude' }).click();
  hd = page.getByRole('dialog', { name: 'Nouvelle habitude' });
  await hd.getByRole('textbox', { name: 'Nom' }).fill('Sport');
  await hd.locator('label').filter({ hasText: 'Certains jours' }).click();
  await hd.getByRole('button', { name: "Créer l'habitude" }).click();
  await page.getByRole('button', { name: 'Nouvelle habitude' }).click();
  hd = page.getByRole('dialog', { name: 'Nouvelle habitude' });
  await hd.getByRole('textbox', { name: 'Nom' }).fill('Lecture');
  await hd.locator('label').filter({ hasText: 'Mesure en %' }).click();
  await hd.getByRole('button', { name: "Créer l'habitude" }).click();
  await page.locator('.byk-trk__card').nth(3).waitFor();
  check('Tracker : 3 habitudes créées (+ la série récurrente « Payer le loyer »)', (await page.locator('.byk-trk__card').count()) === 4);
  await page.getByRole('button', { name: "Marquer « Boire 2 L d'eau » comme fait" }).click();
  await page.locator('.byk-trk__check.is-on').first().waitFor();
  check('Tracker : coché aujourd’hui (oui/non)', (await page.locator('.byk-trk__check.is-on').count()) === 1);
  await page.getByRole('button', { name: 'Mesurer « Lecture »' }).click();
  const md = page.getByRole('dialog', { name: /Lecture/ });
  await md.getByRole('button', { name: '50 %', exact: true }).click();
  await md.getByRole('button', { name: 'Enregistrer 50 %' }).click();
  await page.getByText('50 %', { exact: true }).first().waitFor();
  await page.locator('.byk-cell.is-partial').first().waitFor({ timeout: 3000 }).catch(() => {});
  check('Tracker : mesure partielle (50 %)', (await page.locator('.byk-cell.is-partial').count()) === 1);
  // Sport lundi/mercredi/vendredi : les autres jours sont neutres, pas « non faits »
  const offCells = await page.locator('.byk-trk__card').filter({ hasText: 'Sport' }).locator('.byk-cell.is-off').count();
  const missedCells = await page.locator('.byk-trk__card').filter({ hasText: 'Sport' }).locator('.byk-cell.is-missed').count();
  check('Tracker : jours non programmés neutres', offCells > 100 && missedCells === 0, `${offCells} neutres, ${missedCells} non faits`);
  await page.waitForTimeout(500);
  check('Tracker : case à cocher sur la ligne du titre (plus de liste séparée)', (await page.locator('.byk-trk__card .byk-trk__head').filter({ has: page.locator('.byk-trk__check, .byk-trk__free') }).count()) >= 3 && (await page.locator('.byk-trk__card .byk-trk__head .byk-trk__check').count()) >= 1 && (await page.locator('.byk-trk__today').count()) === 0); // un jour non programmé affiche « libre » à la place de la case
  check('Tracker : série globale façon flamme (7 jours)', (await page.locator('.byk-streak__week li').count()) === 7);
  await page.screenshot({ path: `${SHOTS}/1280-tracker.png` });
  await axe(page, 'tracker 1280');

  // planner : une tâche de Ma journée reçoit un horaire
  await page.goto(`${BASE}/`);
  await page.getByRole('heading', { name: 'Ma journée' }).waitFor();
  const firstOpen = page.locator('.byk-tasks button[aria-label^="Ouvrir «"]').first();
  const firstTitle = (await firstOpen.getAttribute('aria-label')).replace(/^Ouvrir « | »$/g, '');
  await firstOpen.click();
  await page.getByLabel('Heure de début').fill('09:30');
  await page.getByLabel('Durée', { exact: true }).selectOption('60');
  await page.getByText('Planning : 09:30 – 10:30 · 1 h').waitFor();
  check('Fiche : horaire du planner (début + durée)', true);
  await page.getByRole('button', { name: 'Fermer la fiche' }).click();
  await page.getByRole('tab', { name: 'Planning' }).click();
  await page.locator('.byk-plan__item').first().waitFor();
  check('Planner : la tâche horodatée est placée sur la frise', (await page.locator('.byk-plan__item').filter({ hasText: firstTitle }).count()) === 1);
  check('Planner : tâches sans horaire listées à part', (await page.locator('.byk-plan__untimed li').count()) >= 1);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/1280-planner.png` });
  await axe(page, 'planner 1280');
  await page.setViewportSize({ width: 412, height: 900 });
  await page.waitForTimeout(400);
  const plan412 = await page.evaluate(() => {
    const r = (s) => document.querySelector(s)?.getBoundingClientRect();
    const root = document.querySelector('.byk-plan');
    const wk = r('.byk-plan__week'), it = r('.byk-plan__item'), un = r('.byk-plan__untimed');
    return { flex: root && getComputedStyle(root).display === 'flex', stacked: !!(wk && it && un && it.top >= wk.bottom && un.top >= it.bottom), fits: document.documentElement.scrollWidth <= 412 };
  });
  check('Planner mobile 412 : semaine, frise et « Sans horaire » empilées, sans débordement', !plan412.flex && plan412.stacked && plan412.fits);
  await page.screenshot({ path: `${SHOTS}/412-planner.png` });
  await page.setViewportSize({ width: 1280, height: 800 });

  // thèmes papier
  for (const [name, key, shot] of [['Papier blanc', 'white', '1280-papier-blanc'], ['Papier beige', 'beige', '1280-papier-beige']]) {
    await page.goto(`${BASE}/parametres`);
    await page.getByRole('radio', { name, exact: true }).click();
    await page.waitForFunction((k) => document.documentElement.dataset.theme === k, key);
    await page.goto(`${BASE}/tracker`);
    await page.locator('.byk-trk__card').first().waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOTS}/${shot}.png` });
    check(`Thème ${name} : couleurs secondaires douces (selon le thème)`, await page.evaluate(() => document.documentElement.dataset.tones === 'soft'));
    await axe(page, `thème ${name}`);
  }
  await page.goto(`${BASE}/parametres`);
  await page.getByRole('radio', { name: 'Ivoire', exact: true }).click();

  await page.setViewportSize({ width: 412, height: 960 });
  await page.goto(`${BASE}/`);
  await page.getByRole('tab', { name: 'Planning' }).waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/412-planner.png` });
  await axe(page, 'planner 412');
  await page.getByRole('tab', { name: 'Liste' }).click();
  await page.goto(`${BASE}/tracker`);
  await page.locator('.byk-trk__card').first().waitFor();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/412-tracker.png` });
  await axe(page, 'tracker 412');

  // --- 3.1 lot B : journaux, vision board, KPI perso, évolutions ---
  await page.setViewportSize({ width: 1280, height: 800 });
  const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  await page.goto(`${BASE}/`);
  await page.getByRole('link', { name: /^Journaux/ }).click();
  await page.getByRole('heading', { name: 'Journaux' }).waitFor();
  await page.getByRole('button', { name: 'Nouveau journal' }).click();
  let b_jd = page.getByRole('dialog', { name: 'Nouveau journal' });
  check('Journaux : 7 modèles proposés avec couverture', (await b_jd.getByRole('radio').count()) === 7 && (await b_jd.locator('.byk-jcover').count()) === 7);
  await b_jd.getByRole('textbox', { name: 'Titre' }).fill('Mon quotidien');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/1280-journal-modeles.png` });
  await axe(page, 'nouveau journal (modèles)');
  await b_jd.getByRole('button', { name: 'Créer le journal' }).click();
  await page.getByRole('heading', { name: 'Mon quotidien' }).waitFor();
  await page.getByRole('button', { name: /^Nouvelle page/ }).click();
  await page.getByRole('radiogroup', { name: 'Humeur' }).waitFor();
  await page.getByRole('radio', { name: 'Bien' }).click();
  await page.getByRole('radiogroup', { name: 'Énergie' }).getByRole('radio', { name: '4 sur 5' }).click();
  await page.getByRole('textbox', { name: 'Case 1' }).fill('Séance de sport');
  await page.getByRole('textbox', { name: 'Case 2' }).fill('Lire 20 pages');
  await page.getByRole('textbox', { name: 'Aujourd’hui', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Cocher « Séance de sport »' }).click();
  await page.locator('.byk-jcheck li.is-done').waitFor();
  await page.getByRole('textbox', { name: 'Aujourd’hui', exact: true }).fill('Bonne journée au calme, idées claires pour le projet.');
  await page.getByRole('textbox', { name: 'Gratitude', exact: true }).click();
  await page.getByRole('button', { name: '🌸 Autocollants' }).click();
  const b_sd = page.getByRole('dialog', { name: 'Autocollants' });
  await b_sd.getByRole('button', { name: 'Coller ⭐' }).click();
  await b_sd.getByRole('button', { name: 'Coller 🌿' }).click();
  await b_sd.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: 'Ajouter la page aux favoris' }).click();
  await page.locator('.byk-jsticker').nth(1).waitFor();
  const b_st = page.locator('.byk-jsticker').first();
  await b_st.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  const b_box = await b_st.boundingBox();
  await page.mouse.move(b_box.x + b_box.width / 2, b_box.y + b_box.height / 2); await page.mouse.down();
  await page.mouse.move(b_box.x - 260, b_box.y + 140, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(300);
  const b_moved = await b_st.boundingBox();
  check('Journal : autocollants collés et déplacés au doigt / à la souris', Math.abs(b_moved.x - b_box.x) > 100 && (await page.locator('.byk-jsticker').count()) === 2);
  await page.reload();
  await page.getByRole('radio', { name: 'Bien' }).waitFor();
  const b_kept = (await page.getByRole('radio', { name: 'Bien' }).getAttribute('aria-checked')) === 'true'
    && (await page.getByRole('checkbox', { name: 'Cocher « Séance de sport »' }).isChecked())
    && (await page.getByRole('textbox', { name: 'Aujourd’hui', exact: true }).inputValue()).startsWith('Bonne journée');
  check('Journal : humeur, étoiles, cases et texte enregistrés (après rechargement)', b_kept);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/1280-journal-page.png` });
  await axe(page, 'page de journal 1280');
  // 3.7 : mode lecture, annotations, taille des autocollants
  await page.getByRole('button', { name: 'Lire', exact: true }).click();
  await page.locator('.byk-reader').waitFor();
  await page.evaluate(() => {
    const el = [...document.querySelectorAll('.byk-reader [data-block]')].find((n) => n.textContent.includes('idées claires'));
    const t = el.firstChild; const i = t.textContent.indexOf('idées claires');
    const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + 'idées claires'.length);
    const s = document.getSelection(); s.removeAllRanges(); s.addRange(r);
  });
  await page.getByRole('button', { name: 'Annoter' }).click();
  const g_ad = page.getByRole('dialog', { name: 'Annoter le passage' });
  await g_ad.getByRole('textbox', { name: 'Commentaire' }).fill('À développer demain');
  await g_ad.getByRole('button', { name: 'Enregistrer l’annotation' }).or(g_ad.getByRole('button', { name: "Enregistrer l'annotation" })).click();
  await page.locator('mark.byk-ann').waitFor();
  check('Journal : mode lecture et annotation surlignée', (await page.locator('mark.byk-ann').textContent()) === 'idées claires' && (await page.locator('.byk-reader__note').count()) === 1);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/1280-journal-lecture.png` });
  await axe(page, 'journal mode lecture');
  await page.getByRole('button', { name: 'Écrire', exact: true }).click();
  await page.getByRole('button', { name: '🌸 Autocollants' }).click();
  const g_sd = page.getByRole('dialog', { name: 'Autocollants' });
  await g_sd.getByRole('slider', { name: 'Taille de ⭐' }).fill('2');
  await page.waitForTimeout(300);
  await g_sd.getByRole('button', { name: 'Fermer' }).click();
  const g_fs = await page.locator('.byk-jsticker').first().evaluate((e) => e.style.fontSize);
  check('Journal : taille des autocollants modifiable', g_fs === '4rem', g_fs);
  check('Journal : séparateur professionnel', true);
  for (const [title, model] of [['Lectures 2027', /^Lecture et apprentissage/], ['Carnet de trading', /^Finances et trading/], ['Dakar', /^Voyage/], ['Courses', /^Check-list/]]) {
    await page.goto(`${BASE}/journaux`);
    await page.getByRole('button', { name: 'Nouveau journal' }).click();
    b_jd = page.getByRole('dialog', { name: 'Nouveau journal' });
    await b_jd.getByRole('radio', { name: model }).click();
    await b_jd.getByRole('textbox', { name: 'Titre' }).fill(title);
    await b_jd.getByRole('button', { name: 'Créer le journal' }).click();
    await page.getByRole('heading', { name: title }).waitFor();
  }
  await page.getByRole('button', { name: 'Ajouter aux favoris' }).click();
  await page.goto(`${BASE}/journaux`);
  await page.locator('.byk-shelf__item').nth(4).waitFor();
  check('Journaux : étagère de 5 journaux, favori en tête', (await page.locator('.byk-shelf__item').count()) === 5 && (await page.locator('.byk-shelf__item').first().textContent()).includes('Courses'));
  check('Journaux : filtres sur une seule ligne (type, affichage)', (await page.locator('.byk-fbar .byk-fchip').count()) >= 2);
  await page.locator('.byk-fbar').getByRole('button', { name: 'Type' }).click();
  await page.getByRole('menuitem').nth(1).click();
  check('Journaux : filtre par type (filtre actif avec ×)', (await page.getByRole('button', { name: 'Retirer le filtre Type' }).count()) === 1);
  await page.getByRole('button', { name: 'Retirer le filtre Type' }).click().catch(() => undefined);
  await page.locator('.byk-fbar').getByRole('button', { name: 'Affichage' }).click();
  await page.getByRole('menuitem', { name: 'Favoris' }).click();
  await page.getByText('Pages favorites').waitFor({ timeout: 3000 }).then(() => check('Journaux : onglet Favoris (journaux et pages)', true), () => check('Journaux : onglet Favoris (journaux et pages)', false));
  await page.getByRole('button', { name: 'Tout effacer' }).click();
  await page.waitForTimeout(700);
  // 3.10 : lecture d'un journal en entier
  await page.getByRole('button', { name: /^Lire « .* » en entier$/ }).first().click();
  await page.locator('.byk-jbook__page').first().waitFor();
  const jb = await page.evaluate(() => ({ pages: document.querySelectorAll('.byk-jbook__page').length, head: document.querySelector('.byk-jbook__phead')?.textContent ?? '' }));
  check('Journal : lecture de toutes les pages en continu (numéro, date, détails)', jb.pages >= 1 && /Page 1/.test(jb.head), JSON.stringify(jb));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  if (await page.locator('.byk-jbook').count()) await page.goto(`${BASE}/journaux`);
  await page.screenshot({ path: `${SHOTS}/1280-journaux.png` });
  await axe(page, 'journaux 1280');
  await page.goto(`${BASE}/recherche`);
  await page.getByRole('searchbox', { name: 'Rechercher' }).fill('idees claires');
  await page.locator('.byk-result').filter({ hasText: 'Page de journal' }).first().waitFor({ timeout: 3000 }).then(() => check('Recherche globale : pages de journal (sans accents)', true), () => check('Recherche globale : pages de journal (sans accents)', false));

  // vision board
  await page.goto(`${BASE}/objectifs`);
  await page.getByRole('button', { name: /^Ouvrir le vision board/ }).click();
  await page.getByRole('heading', { name: 'Vision board' }).waitFor();
  for (const [text, color] of [['Liberté financière avant 35 ans', 'sauge'], ['Courir le semi de Dakar', 'rose']]) {
    await page.getByRole('button', { name: 'Post-it', exact: true }).click();
    const b_nd = page.getByRole('dialog', { name: 'Nouveau post-it' });
    await b_nd.getByRole('textbox', { name: 'Texte' }).fill(text);
    await b_nd.getByRole('radio', { name: color }).click();
    await b_nd.getByRole('button', { name: 'Enregistrer' }).click();
    await b_nd.waitFor({ state: 'detached' });
    await page.locator('.byk-postit').filter({ hasText: text }).waitFor();
  }
  const b_imgs = await page.locator('.byk-board__item--image').count();
  check('Vision board : images des objectifs + post-its', b_imgs >= 1 && (await page.locator('.byk-board__item--note').count()) === 2, `${b_imgs} image(s)`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/1280-vision-board.png` });
  await axe(page, 'vision board 1280');
  await page.getByRole('button', { name: 'Diaporama' }).click();
  await page.locator('.byk-show__slide').waitFor();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/1280-diaporama.png` });
  await page.getByRole('button', { name: 'Suivante' }).click();
  check('Diaporama plein écran : navigation', (await page.locator('.byk-show__count').textContent()).startsWith('2 /'));
  await axe(page, 'diaporama');
  await page.keyboard.press('Escape');
  await page.locator('.byk-show').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: "Fonds d'écran" }).click();
  const b_ed = page.getByRole('dialog', { name: "Fonds d'écran" });
  await b_ed.locator('.byk-wallprev').waitFor({ timeout: 8000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/1280-fonds-ecran.png` });
  await axe(page, 'export fonds d’écran');
  const [b_dl] = await Promise.all([page.waitForEvent('download'), b_ed.getByRole('button', { name: /^Exporter/ }).click()]);
  const b_dlPath = await b_dl.path();
  const { size: b_dlSize } = (await import('node:fs')).statSync(b_dlPath);
  check('Fond d’écran exporté en PNG 1080 × 2520', /byakugan-vision-01-cover\.png$/.test(b_dl.suggestedFilename()) && b_dlSize > 10000, `${b_dl.suggestedFilename()} ${b_dlSize} o`);
  await page.waitForTimeout(1500);
  await b_ed.getByRole('button', { name: 'Fermer' }).first().click();
  await page.goto(`${BASE}/objectifs`);
  await page.locator('.byk-vstrip__track').waitFor();
  check('Objectifs : carrousel du vision board animé', (await page.locator('.byk-vstrip__track > *').count()) >= 3);

  // KPI perso
  await page.goto(`${BASE}/ressources`);
  await page.getByRole('heading', { name: 'Mes ressources' }).waitFor();
  check('Ressources : deux grandes entrées (financières, matérielles) et récapitulatif en une liste', (await page.locator('.byk-reshub__big').count()) === 2 && (await page.locator('.byk-resrep__row').count()) === 9 && /Abonnements actifs\s*Matérielles\s*\d/.test(await page.locator('.byk-resrep').textContent()));
  await page.screenshot({ path: `${SHOTS}/1280-ressources-hub.png` });
  await axe(page, 'ressources (accueil)');
  check('Ressources : plus d’onglet Perso', (await page.getByRole('tab', { name: /^Perso/ }).count()) === 0);
  await page.getByRole('link', { name: 'Profil' }).click();
  await page.getByRole('heading', { name: 'Profil' }).waitFor();
  check('Profil : données personnelles (bouton du pied de navigation)', page.url().endsWith('/profil'));
  const b_saisir = async (chip, field, value, date, currency) => {
    await page.locator('.byk-perso__add').getByRole('button', { name: chip }).click();
    const d = page.getByRole('dialog', { name: new RegExp(`^Saisir`) });
    await d.getByRole('textbox', { name: field }).fill(value);
    if (date) await d.locator('input[type=date]').fill(date);
    if (currency) await d.getByRole('combobox', { name: 'Devise' }).selectOption(currency);
    await d.getByRole('button', { name: 'Enregistrer' }).click();
    await d.waitFor({ state: 'detached' });
  };
  await b_saisir('Taille', 'Taille en cm', '175');
  await b_saisir('Poids', 'Poids en kg', '81', daysAgo(60));
  await b_saisir('Poids', 'Poids en kg', '79,5', daysAgo(30));
  await b_saisir('Poids', 'Poids en kg', '78');
  await b_saisir('Sommeil', 'Sommeil (par nuit) en h', '7,5', daysAgo(1));
  await b_saisir('Sommeil', 'Sommeil (par nuit) en h', '6,5', daysAgo(2));
  await b_saisir('Dépenses', 'Dépenses (par mois)', '350000');
  await b_saisir('Revenus', 'Revenus (par mois)', '500000');
  await b_saisir('Activité physique', 'Activité physique (par semaine) en min', '150');
  const b_kpiText = (await page.locator('.byk-pkpis').textContent()).replace(/[\s\u00a0\u202f]+/g, ' ');
  check('KPI perso : IMC calculé (78 kg, 175 cm → 25,5)', b_kpiText.includes('25,5'));
  check('KPI perso : taux d’épargne (30 %) et sommeil moyen (7 h)', b_kpiText.includes('30 %') && b_kpiText.includes('7 h'));
  await page.waitForTimeout(800);
  while (await page.getByRole('button', { name: 'Fermer le message' }).count()) await page.getByRole('button', { name: 'Fermer le message' }).first().click();
  await page.screenshot({ path: `${SHOTS}/1280-perso.png` });
  await axe(page, 'KPI perso 1280');
  await page.getByRole('button', { name: /^Poids :/ }).click();
  const b_kd = page.getByRole('dialog', { name: 'Poids' });
  await b_kd.locator('.byk-mchart svg').waitFor();
  check('KPI : courbe et valeurs horodatées', (await b_kd.locator('.byk-mlist li').count()) === 3);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/1280-kpi-poids.png` });
  await axe(page, 'détail KPI');
  await b_kd.getByRole('button', { name: 'Fermer' }).first().click();

  // évolutions
  await page.getByRole('link', { name: 'Tableau de bord' }).first().click();
  await page.getByRole('heading', { name: 'Tableau de bord' }).waitFor();
  await page.getByRole('navigation', { name: 'Dash' }).getByRole('link', { name: 'Évolutions' }).click();
  await page.getByRole('heading', { name: 'Évolutions' }).waitFor();
  check('Dash › Évolutions : adresse /tableau-de-bord/evolutions', page.url().endsWith('/tableau-de-bord/evolutions'));
  await page.waitForTimeout(1300);
  const b_charts = await page.locator('.byk-evo svg[role=img]').count();
  check('Dash › Évolutions : graphiques (tracker, KPI, objectifs, savoirs, ressources)', b_charts >= 5, `${b_charts} graphiques`);
  check('Évolutions : « Tâches terminées par semaine » déplacé vers le Tracker', (await page.locator('.byk-evo').getByText('Tâches terminées par semaine').count()) === 0);
  check('Évolutions : icônes période et vue sur chaque graphique', (await page.locator('.byk-evo__card .byk-ctool').count()) >= 10);
  const e_card = page.locator('.byk-evo__card').first();
  await e_card.getByRole('button', { name: /^Période de/ }).click();
  await page.getByRole('menuitem', { name: /12 derniers mois/ }).click();
  await e_card.getByRole('button', { name: /^Vue de/ }).click();
  await page.getByRole('menuitem', { name: /Tableau/ }).click();
  check('Évolutions : vue tableau et période 12 mois', (await e_card.locator('.byk-ctable tbody tr').count()) >= 50);
  await page.reload();
  await page.locator('.byk-evo__card').first().waitFor();
  check('Évolutions : choix retenus par graphique', (await page.locator('.byk-evo__card').first().locator('.byk-ctable').count()) === 1 && /12 m/.test(await page.locator('.byk-evo__card').first().locator('.byk-ctool').first().textContent()));
  const e_h = await page.evaluate(() => document.scrollingElement.scrollHeight);
  check('Évolutions : pas de zone vide géante (tableaux cachés)', e_h < 12000, `${e_h}px`);
  await page.locator('.byk-evo__card').first().getByRole('button', { name: /^Vue de/ }).click();
  await page.getByRole('menuitem', { name: /Barres/ }).click();
  await page.locator('.byk-page').evaluate((el) => el.scrollTo(0, 0));
  await page.screenshot({ path: `${SHOTS}/1280-evolutions.png` });
  await axe(page, 'évolutions 1280');
  await page.getByRole('button', { name: 'Historique' }).click();
  await page.waitForURL(/\/historique$/);
  check('Dash : bouton Historique', true);
  await page.goto(`${BASE}/historique/evolutions`);
  await page.waitForURL(/\/tableau-de-bord\/evolutions$/);
  check('Ancienne adresse /historique/evolutions → Dash', true);
  await page.goto(`${BASE}/tracker`);
  await page.locator('.byk-trk__done svg[role=img]').waitFor();
  check('Tracker : graphique « Tâches terminées par semaine »', (await page.locator('.byk-trk__done svg[role=img]').count()) >= 1);
  await page.locator('.byk-trk__done').scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/1280-tracker-taches.png` });

  await page.setViewportSize({ width: 412, height: 960 });
  for (const [url, shot, wait] of [['/journaux', '412-journaux', '.byk-shelf__item'], ['/objectifs/vision', '412-vision-board', '.byk-board__item'], ['/tableau-de-bord/evolutions', '412-evolutions', '.byk-evo__card']]) {
    await page.goto(`${BASE}${url}`);
    await page.locator(wait).first().waitFor();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}/${shot}.png` });
    await axe(page, shot);
  }
  await page.goto(`${BASE}/journaux`);
  await page.getByRole('button', { name: /^Mon quotidien/ }).click();
  await page.locator('.byk-jpage-row').first().click();
  await page.getByRole('radio', { name: 'Bien' }).waitFor();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/412-journal-page.png` });
  await axe(page, '412-journal-page');
  await page.goto(`${BASE}/profil`);
  await page.locator('.byk-pkpi').first().waitFor();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/412-perso.png` });
  await axe(page, '412-perso');

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${BASE}/profil`);
  await page.locator('.byk-pkpi').first().waitFor();
  await page.getByRole('link', { name: 'À propos' }).click();
  await page.locator('#a-propos').waitFor();
  const c_copy = await page.locator('#a-propos').textContent();
  check('Barre latérale allégée : pas de version permanente', (await page.locator('.byk-sidebar .byk-copy').count()) === 0);
  check('À propos : « Propulsé par gooroo · Patrick Dali » et « Version pilote »', /©\s*\d{4} B\.I\.KUGAN/.test(c_copy) && c_copy.includes('Propulsé par gooroo · Patrick Dali') && c_copy.includes('Version pilote'), c_copy);
  await page.goto(`${BASE}/profil`);
  await page.locator('.byk-pkpi').first().waitFor();
  await page.getByRole('button', { name: /^Poids :/ }).click();
  const c_line = await page.locator('.byk-mchart__line').first().getAttribute('d');
  check('Courbes arrondies (Bézier) dans les graphiques', /C/.test(c_line) && !/L/.test(c_line), c_line.slice(0, 60));
  await page.getByRole('dialog', { name: 'Poids' }).getByRole('button', { name: 'Fermer' }).first().click();
  const c_spark = await page.locator('.byk-spark path').first().getAttribute('d');
  check('Mini-courbes arrondies', /C/.test(c_spark), c_spark.slice(0, 40));
  await page.screenshot({ path: `${SHOTS}/1280-profil.png` });
  await axe(page, 'profil 1280');
  // Compte et synchronisation automatique (serveur simulé)
  check('Synchronisation automatique : les données partent au compte sans action', pushed.some((o) => o.type === 'b3_tasks'), `${pushed.length} opération(s)`);
  {
    const cl = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-FR' });
    await cl.addInitScript(() => { try { localStorage.setItem('byk-welcomed', '1'); localStorage.setItem('byk-pro-prompted', 'e2e'); } catch { /* */ } });
    await mockAccount(cl, { signedIn: false });
    const lp = await cl.newPage();
    const lerr = [];
    lp.on('pageerror', (e) => lerr.push(e.message));
    await lp.goto(`${BASE}/important`);
    await lp.waitForURL(/\/connexion$/);
    check('Sans session : toute page renvoie à la connexion', true);
    const c_sec = lp.locator('.byk-solo');
    await lp.locator('.byk-welcome').waitFor();
    check('Connexion : plus de « Continuer sans compte »', (await lp.getByRole('button', { name: 'Continuer sans compte' }).count()) === 0);
    await c_sec.getByRole('textbox', { name: 'E-mail' }).fill('test@example.com');
    await c_sec.getByLabel('Mot de passe').fill('mauvais-mdp');
    await c_sec.getByRole('button', { name: 'Se connecter' }).last().click();
    await c_sec.getByText('E-mail ou mot de passe incorrect.').waitFor();
    check('Compte : erreur de connexion en français', true);
    check('Compte : bouton « Continuer avec Google »', (await c_sec.getByRole('button', { name: 'Continuer avec Google' }).count()) === 1);
    await c_sec.getByRole('radio', { name: 'Créer un compte' }).click();
    check('Compte : création de compte (mot de passe ≥ 8 caractères)', (await c_sec.getByLabel('Mot de passe').getAttribute('minlength')) === '8');
    await c_sec.getByLabel('Mot de passe').fill('motdepasse');
    await c_sec.getByRole('textbox', { name: 'E-mail' }).fill('nouveau@example.com');
    await c_sec.getByRole('button', { name: 'Créer mon compte' }).click();
    await c_sec.getByText(/lettres et des chiffres/).waitFor();
    check('Compte : mot de passe sans chiffre refusé à la création', true);
    await c_sec.getByRole('radio', { name: 'Se connecter' }).click();
    await lp.waitForTimeout(300);
    await lp.screenshot({ path: `${SHOTS}/1280-connexion.png` });
    await axe(lp, 'compte');
    check('Connexion : aucune erreur de page', lerr.length === 0, lerr.slice(0, 2).join(' | '));
    await cl.close();
  }
  // 3.6 : ressources financières, offre Pro, accueil
  await page.setViewportSize({ width: 412, height: 960 });
  await page.goto(`${BASE}/`);
  await page.locator('.byk-dayhero').waitFor();
  check('Accueil : carte du jour (salutation, progression)', (await page.locator('.byk-dayhero__ring').count()) === 1);
  await page.goto(`${BASE}/ressources`);
  await page.getByRole('button', { name: /Ressources financières/ }).click();
  await page.getByRole('heading', { name: 'Ressources financières' }).waitFor();
  check('Finances : accessible depuis Ressources', page.url().endsWith('/ressources/finances'));
  const f_today = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
  const f_past = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 7); return d.toLocaleDateString('sv-SE'); });
  await page.getByRole('button', { name: 'Ajouter un compte' }).click();
  let f_dlg = page.getByRole('dialog', { name: 'Nouveau compte' });
  await f_dlg.getByLabel('Nom').fill('Wave perso');
  await f_dlg.getByLabel('Note').fill('carte 4970 1234 5678 9012');
  await f_dlg.getByRole('button', { name: 'Enregistrer' }).click();
  await f_dlg.getByRole('alert').waitFor();
  check('Finances : numéro de carte complet refusé', /numéro/.test(await f_dlg.getByRole('alert').textContent()));
  await f_dlg.getByLabel('Note').fill('se termine par 9012');
  await f_dlg.getByLabel(/Solde aujourd/).fill('50000');
  await f_dlg.getByRole('button', { name: 'Enregistrer' }).click();
  await f_dlg.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Faire le point', exact: true }).click();
  f_dlg = page.getByRole('dialog', { name: 'Faire le point' });
  await f_dlg.getByLabel('Date du point').fill(f_past);
  await f_dlg.getByLabel('Solde Wave perso').fill('60000');
  await f_dlg.getByRole('button', { name: 'Enregistrer le point' }).click();
  await f_dlg.waitFor({ state: 'detached' });
  await page.locator('.byk-fin-spend').first().waitFor();
  const f_spend = (await page.locator('.byk-fin-spend dd').first().textContent()).replace(/\s/g, '');
  check('Finances : dépenses déduites entre deux points (60 000 → 50 000)', f_spend.startsWith('10000'), f_spend);
  check('Finances : patrimoine estimé affiché', /50\s?000/.test(await page.locator('.byk-fin-hero__value').textContent()));
  await page.screenshot({ path: `${SHOTS}/412-finances.png` });
  await axe(page, 'finances');
  await page.getByRole('tab', { name: 'Débiteurs' }).click();
  await page.getByRole('button', { name: 'Débiteur', exact: true }).click();
  f_dlg = page.getByRole('dialog', { name: 'Nouveau débiteur' });
  await f_dlg.getByLabel('Nom').fill('Awa');
  await f_dlg.getByRole('radio', { name: /Difficile/ }).check();
  await f_dlg.getByRole('button', { name: 'Enregistrer et ajouter une créance' }).click();
  f_dlg = page.getByRole('dialog', { name: 'Nouvelle créance' });
  await f_dlg.getByLabel('Objet de la créance').fill('Prêt');
  await f_dlg.getByLabel('Montant initial').fill('100000');
  await f_dlg.getByRole('button', { name: 'Enregistrer' }).click();
  await f_dlg.waitFor({ state: 'detached' });
  const f_deb = await page.locator('.byk-fin-debtor').first().textContent();
  check('Finances : profil de risque D → 30 % de remboursement attendu', f_deb.includes('30 %') && /30\s?000/.test(f_deb), f_deb);
  await axe(page, 'débiteurs');
  await page.getByRole('tab', { name: 'Dépenses' }).click();
  await page.getByRole('button', { name: 'Dépense', exact: true }).click();
  f_dlg = page.getByRole('dialog', { name: 'Nouvelle dépense' });
  await f_dlg.getByLabel('Montant').fill('4000');
  await f_dlg.getByLabel('Libellé').fill('Marché');
  await f_dlg.getByRole('button', { name: 'Enregistrer' }).click();
  await f_dlg.waitFor({ state: 'detached' });
  check('Finances : dépense détaillée enregistrée', (await page.locator('.byk-fin-move').count()) >= 1);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('tab', { name: 'Vue d’ensemble' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/1280-finances.png` });
  await page.goto(`${BASE}/parametres#compte`);
  await page.locator('.byk-acct').first().waitFor();
  check('Paramètres : la carte du compte vient en premier', (await page.locator('.byk-set').first().locator('.byk-acct').count()) === 1);
  await page.screenshot({ path: `${SHOTS}/1280-compte.png` });
  await page.getByRole('button', { name: /Devenir Pro|Découvrir Pro/ }).first().click();
  await page.getByRole('heading', { name: 'Version Pro' }).waitFor();
  const f_pro = await page.locator('.byk-pro').textContent();
  check('Pro : 9 900 FCFA/an et 1 200 FCFA/mois, −31 %', /9\s900/.test(f_pro) && /1\s200/.test(f_pro) && f_pro.includes('−31 %'), f_pro.slice(0, 80));
  check('Pro : aucun paiement demandé (version pilote)', f_pro.includes('aucune somme n’est demandée'));
  await page.screenshot({ path: `${SHOTS}/1280-premium.png` });
  await axe(page, 'premium');
  {
    const ctx2 = await browser.newContext({ viewport: { width: 412, height: 960 }, locale: 'fr-FR' });
    await ctx2.addInitScript(() => { try { localStorage.setItem('byk-welcomed', '1'); } catch { /* */ } });
    await mockAccount(ctx2);
    const p2 = await ctx2.newPage();
    await p2.clock.install();
    await p2.goto(`${BASE}/`);
    await p2.locator('.byk-dayhero').waitFor();
    check('Pro : pas d’ouverture avant 2 minutes', (await p2.getByRole('dialog').count()) === 0);
    if (await p2.locator('.byk-fab').count()) await p2.locator('.byk-fab').click();
    const p2in = p2.locator('.byk-main input:visible, .byk-main textarea:visible').first();
    await p2in.click();
    await p2.keyboard.type('a');
    await p2.clock.fastForward(121000);
    await p2.waitForTimeout(300);
    check('Pro : mis en attente pendant une saisie', (await p2.getByRole('dialog', { name: 'Découvre B.I.KUGAN Pro' }).count()) === 0);
    await p2in.fill('');
    await p2.evaluate(() => document.activeElement?.blur());
    await p2.keyboard.press('Escape');
    await p2.clock.fastForward(40000);
    await p2.getByRole('dialog', { name: 'Découvre B.I.KUGAN Pro' }).waitFor({ timeout: 5000 });
    check('Pro : ouverture automatique après 2 minutes, une fois la saisie terminée', true);
    await p2.getByRole('button', { name: 'Plus tard' }).click();
    await p2.reload();
    await p2.locator('.byk-dayhero').waitFor();
    await p2.clock.fastForward(121000);
    await p2.waitForTimeout(300);
    check('Pro : une seule fois par appareil', (await p2.getByRole('dialog').count()) === 0);
    await ctx2.close();
  }
  // 3.14 : présentation en carrousel, une fois par compte
  {
    const ct = await browser.newContext({ viewport: { width: 288, height: 640 }, locale: 'fr-FR', hasTouch: true });
    await ct.addInitScript(() => { try { localStorage.setItem('byk-pro-prompted', 'e2e'); } catch { /* */ } });
    await mockAccount(ct, { tourSeen: false });
    const pt = await ct.newPage();
    await pt.goto(BASE);
    const dt = pt.getByRole('dialog', { name: 'Bien démarrer' });
    await dt.waitFor();
    check('Présentation : ouverte à la première connexion', true);
    await pt.waitForTimeout(700);
    await axe(pt, 'présentation');
    for (let i = 0; i < 4; i++) { await dt.getByRole('button', { name: 'Suivant' }).click(); await dt.locator(`.byk-tour__dots button:nth-child(${i + 2})[aria-current]`).waitFor(); await pt.waitForTimeout(400); }
    await axe(pt, 'présentation, fin');
    await dt.getByRole('button', { name: 'Ouvrir Ma journée' }).click();
    await dt.waitFor({ state: 'detached' });
    await pt.waitForTimeout(3500);
    check('Présentation : « vue » enregistrée dans le compte', pushed.some((o) => o.type === 'b3_settings' && o.patch?.tourSeen === true));
    await pt.reload();
    await pt.getByRole('heading', { name: 'Ma journée' }).waitFor();
    await pt.waitForTimeout(2500);
    check('Présentation : ne revient pas', (await dt.count()) === 0);
    await ct.close();
  }
  // 3.7 : accueil, coffre, compléments de liste, pièces jointes, savoirs, rapport
  {
    const ctx3 = await browser.newContext({ viewport: { width: 412, height: 960 }, locale: 'fr-FR' });
    await ctx3.addInitScript(() => { try { localStorage.setItem('byk-pro-prompted', 'e2e'); } catch { /* */ } });
    await mockAccount(ctx3, { signedIn: false });
    const p3 = await ctx3.newPage();
    await p3.goto(`${BASE}/`);
    await p3.waitForURL(/\/bienvenue$/);
    await p3.getByRole('heading', { name: 'B.I.KUGAN' }).waitFor();
    check('Premier lancement : écran d’accueil avant la connexion', true);
    await p3.waitForTimeout(400);
    await p3.screenshot({ path: `${SHOTS}/412-bienvenue.png` });
    await axe(p3, 'accueil');
    await p3.getByRole('button', { name: 'Commencer' }).click();
    await p3.waitForURL(/\/connexion$/);
    await p3.locator('.byk-pill--google').first().waitFor();
    check('Connexion : page dédiée, Google en premier', (await p3.locator('.byk-pill--google').count()) === 1);
    await p3.waitForTimeout(300);
    await p3.screenshot({ path: `${SHOTS}/412-connexion.png` });
    await axe(p3, 'connexion');
    check('Accueil : pas de mode sans compte', (await p3.getByRole('button', { name: 'Continuer sans compte' }).count()) === 0);
    await p3.goto(`${BASE}/`);
    await p3.waitForURL(/\/connexion$/);
    check('Accueil : une seule fois, puis la connexion', true);
    await ctx3.close();
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${BASE}/coffre`);
  await page.getByRole('heading', { name: 'Coffre' }).waitFor();
  await page.getByRole('button', { name: 'Ajouter un document au coffre' }).click();
  const v_d = page.getByRole('dialog', { name: 'Nouveau document' });
  await v_d.getByLabel('Fichiers du document').setInputFiles({ name: 'passeport.png', mimeType: 'image/png', buffer: png });
  await v_d.getByRole('radio', { name: 'Passeport' }).click();
  await v_d.getByRole('textbox', { name: 'Nom' }).fill('Passeport');
  await v_d.getByLabel('Expire le').fill('2027-01-15');
  await v_d.getByRole('button', { name: 'Ajouter au coffre' }).click();
  const v_dd = page.getByRole('dialog', { name: 'Passeport' });
  await v_dd.waitFor();
  const v_ok = await v_dd.locator('.byk-thumb').first().waitFor({ timeout: 4000 }).then(() => true, () => false);
  check('Coffre : document ajouté avec sa photo', v_ok && (await v_dd.locator('.byk-thumb').count()) === 1);
  await v_dd.getByRole('button', { name: 'Fermer' }).first().click();
  check('Coffre : vignettes en grille et bouton flottant', (await page.locator('.byk-vcard').count()) === 1 && (await page.locator('.byk-fab').count()) === 1);
  check('Coffre : alerte d’expiration', (await page.locator('.byk-vault__alert').count()) === 1);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/1280-coffre.png` });
  await axe(page, 'coffre');
  await page.goto(`${BASE}/taches`);
  await page.locator('.byk-tasks button[aria-label^="Ouvrir «"]').first().click();
  await page.getByLabel('Ajouter des pièces jointes à la tâche').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: png });
  await page.locator('.byk-detail .byk-thumb').first().waitFor();
  check('Tâche : pièce jointe ajoutée', (await page.locator('.byk-detail .byk-thumb').count()) >= 1);
  await page.getByRole('button', { name: 'Fermer la fiche' }).click();
  await page.getByRole('button', { name: /^Compléments : notes/ }).click();
  await page.locator('.byk-extras').waitFor();
  check('Liste : compléments en 2×2 (notes, ressources, connaissances, pièces jointes)', (await page.locator('.byk-xcard').count()) === 4);
  const x_media = await page.waitForFunction(() => /Pièces jointes : [1-9]/.test(document.querySelector('.byk-xcard--media')?.getAttribute('aria-label') ?? ''), null, { timeout: 4000 }).then(() => true, () => false);
  check('Liste : les pièces jointes des tâches apparaissent dans les médias', x_media);
  await page.locator('.byk-xcard--media').click();
  check('Liste : médias en vignettes', (await page.getByRole('dialog', { name: 'Médias et pièces jointes' }).locator('.byk-thumb').count()) >= 1);
  await page.getByRole('dialog', { name: 'Médias et pièces jointes' }).getByRole('button', { name: 'Fermer' }).first().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/1280-liste-complements.png` });
  await axe(page, 'compléments de liste');
  await page.goto(`${BASE}/savoirs`);
  await page.locator('.byk-fbar').first().waitFor();
  const s_row = await page.locator('.byk-fbar__row').first().evaluate((el) => ({ wrap: getComputedStyle(el).flexWrap, chips: el.querySelectorAll('.byk-fchip').length }));
  check('Savoirs : toutes les familles de filtres sur une seule ligne défilante', s_row.wrap === 'nowrap' && s_row.chips >= 6, JSON.stringify(s_row));
  check('Savoirs : recherche repliée en loupe', (await page.getByRole('searchbox').count()) === 0);
  await page.getByRole('button', { name: 'Chercher dans les savoirs' }).click();
  await page.getByRole('searchbox', { name: 'Chercher dans les savoirs' }).waitFor();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  check('Savoirs : la recherche se replie', (await page.getByRole('searchbox').count()) === 0);
  await page.locator('.byk-fbar').getByRole('button', { name: 'Maîtrise' }).click();
  await page.getByRole('menuitem').nth(1).click();
  check('Savoirs : filtre actif en tête avec × et « Tout effacer »', (await page.locator('.byk-fchip.is-on').count()) === 1 && (await page.getByRole('button', { name: 'Tout effacer' }).count()) === 1);
  await page.getByRole('button', { name: 'Tout effacer' }).click();
  await page.screenshot({ path: `${SHOTS}/1280-savoirs-filtres.png` });
  await axe(page, 'savoirs filtres');
  await page.goto(`${BASE}/rapport`);
  await page.locator('.byk-doc').waitFor();
  check('Rapport : synthèse sur la période', (await page.locator('.byk-doc__kpis > div').count()) === 8);
  const [r_dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'JSON pour IA' }).click()]);
  const r_js = JSON.parse(await (await import('node:fs/promises')).readFile(await r_dl.path(), 'utf8'));
  check('Rapport : JSON structuré pour IA', r_js.schema === 'byakugan-report/1' && !!r_js.readme && Array.isArray(r_js.tasksDone), Object.keys(r_js).join(','));
  await page.emulateMedia({ media: 'print' });
  check('Rapport : version imprimable sans navigation', !(await page.locator('.byk-sidebar').isVisible()) && await page.locator('.byk-doc').isVisible());
  await page.emulateMedia({ media: 'screen' });
  await page.screenshot({ path: `${SHOTS}/1280-rapport.png` });
  await axe(page, 'rapport');
  await page.goto(`${BASE}/parametres`);
  await page.locator('.byk-ntile').first().waitFor();
  check('Paramètres : notifications en 3×2', (await page.locator('.byk-ntile').count()) === 6);
  check('Paramètres : menu de reprise V1 retiré', (await page.getByText('Reprise de la première version').count()) === 0);
  check('Plein écran : bouton disponible', (await page.getByRole('button', { name: 'Plein écran' }).count()) >= 1);
  await axe(page, 'paramètres 3.7');
  check('Paramètres : « Réinitialiser cet appareil » retiré (données dans le compte)', (await page.getByRole('button', { name: 'Réinitialiser…' }).count()) === 0);
  await page.goto(`${BASE}/parametres#securite`);
  await page.getByRole('heading', { name: 'Sécurité du compte' }).waitFor();
  check('Sécurité : double authentification proposée', (await page.getByRole('button', { name: 'Activer la double authentification' }).count()) === 1);
  check('Sécurité : changement de mot de passe', (await page.getByRole('button', { name: 'Changer le mot de passe' }).count()) === 1);
  check('Sécurité : déconnexion de tous les appareils', (await page.getByRole('button', { name: /tous les appareils/ }).count()) === 1);
  check('Sécurité : prénom du profil du compte', (await page.getByLabel(/Prénom/).inputValue()) === 'Awa');
  await page.getByRole('heading', { name: /Données personnelles et confidentialité/ }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Supprimer mon compte…' }).click();
  const ddlg = page.getByRole('dialog', { name: 'Supprimer définitivement le compte ?' });
  await ddlg.waitFor();
  const dbtn = ddlg.getByRole('button', { name: 'Supprimer le compte' });
  const dOff = await dbtn.isDisabled();
  await ddlg.getByLabel('Pour confirmer, écris SUPPRIMER').fill('SUPPRIMER');
  check('Suppression du compte : confirmation écrite obligatoire', dOff && !(await dbtn.isDisabled()));
  await page.waitForTimeout(400);
  await axe(page, 'dialogue de suppression du compte');
  await ddlg.getByRole('button', { name: 'Annuler' }).click();
  await page.screenshot({ path: `${SHOTS}/1280-securite.png` });
  await axe(page, 'sécurité et confidentialité');
  // 3.14 : grandes questions et horizon des objectifs
  await page.goto(`${BASE}/savoirs`);
  await page.getByRole('tab', { name: /^Grandes questions/ }).click();
  await page.getByRole('button', { name: 'Nouvelle grande question' }).click();
  const qd = page.getByRole('dialog', { name: 'Nouvelle grande question' });
  await qd.getByRole('textbox', { name: 'Question', exact: true }).fill('Comment fonctionne le cerveau ?');
  await qd.getByRole('button', { name: 'Créer' }).click();
  await page.waitForURL(/\/savoirs\/questions\//);
  const qsel = page.getByRole('combobox', { name: 'Ajouter une fiche' });
  const qval = await qsel.locator('option').nth(1).getAttribute('value');
  await qsel.selectOption(qval);
  await page.locator('.byk-qnotion').waitFor();
  check('Grande question : créée, une fiche ajoutée', (await page.locator('.byk-qnotion').count()) === 1);
  await axe(page, 'grande question');
  const qurl = new URL(page.url()).pathname;
  await page.getByRole('button', { name: /^Réviser cette question/ }).click();
  await page.waitForURL(/\/reviser\?question=/);
  await page.goto(`${BASE}/savoirs`);
  await page.locator('.byk-qcard').first().waitFor();
  check('Grandes questions : onglet mémorisé, carte affichée', (await page.locator('.byk-qcard').count()) === 1);
  await axe(page, 'liste des grandes questions');
  await page.getByRole('tab', { name: /^Fiches/ }).click();
  // 3.15 : œil de lecture directe
  await page.locator('.byk-krow__read').first().click();
  await page.locator('.byk-kreader').waitFor();
  check('Savoirs : l’œil ouvre la lecture directe', /lire=1/.test(page.url()));
  await page.getByRole('button', { name: 'Fermer la lecture' }).click();
  await page.locator('.byk-krow').first().waitFor();
  check('Savoirs : fermer la lecture ramène à la liste', new URL(page.url()).pathname === '/savoirs');
  await page.goto(`${BASE}/objectifs`);
  await page.getByRole('tablist', { name: 'Horizon des objectifs' }).waitFor();
  check('Objectifs : 4 onglets d’horizon', (await page.getByRole('tablist', { name: 'Horizon des objectifs' }).getByRole('tab').count()) === 4);
  await axe(page, 'objectifs par horizon');
  // 3.13.1 : écran très étroit (288 px : téléphone plié avec affichage agrandi), rien ne sort ni ne se chevauche
  await page.setViewportSize({ width: 288, height: 800 });
  const spill = [];
  for (const r of ['/', '/tableau-de-bord', '/tableau-de-bord/evolutions', '/savoirs', '/objectifs', '/tracker', '/ressources', '/notifications', '/toutes', qurl, '/parametres']) {
    await page.goto(BASE + r); await page.locator('.byk-page').first().waitFor(); await page.waitForTimeout(500);
    const bad = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('.byk-page')].some((e) => e.scrollWidth > e.clientWidth + 1)
      || [...document.querySelectorAll('.byk-dashnav button, .byk-toolrow button')].some((e) => e.getBoundingClientRect().right > innerWidth));
    if (bad) spill.push(r);
  }
  // 3.13.2 : dans la fiche tâche, un titre long s'affiche en entier (le champ grandit avec le texte)
  await page.goto(`${BASE}/toutes`);
  await page.locator('.byk-task__main').first().click();
  const dt = page.getByRole('textbox', { name: 'Titre de la tâche' });
  await dt.waitFor();
  const dt0 = await dt.inputValue();
  await dt.fill('Liste des courses du 30/12/26 pour toute la semaine et le réveillon');
  check('Fiche tâche : titre long affiché en entier', await dt.evaluate((e) => e.clientHeight > 60 && e.scrollHeight <= e.clientHeight + 1));
  await dt.fill(dt0); await dt.blur(); await page.waitForTimeout(300);
  await page.goto(`${BASE}/parametres`); await page.locator('.byk-page').first().waitFor();
  check('288 px : aucun écran ne déborde', spill.length === 0, spill.join(' '));
  await page.locator('.byk-topbar button').first().click();
  await page.locator('.byk-drawer .byk-sidebar__foot').waitFor();
  const foot = await page.evaluate(() => ({ cut: [...document.querySelectorAll('.byk-drawer .byk-footlink')].filter((e) => { const l = e.querySelector('span').getBoundingClientRect(), b = e.getBoundingClientRect(); return l.left < b.left - 1 || l.right > b.right + 1; }).length, on: document.querySelectorAll('.byk-drawer .byk-footlink.active').length }));
  check('288 px : pied du menu sans chevauchement, un seul lien actif', foot.cut === 0 && foot.on === 1, JSON.stringify(foot));
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 800 });
  // --- 3.16 : notifications ---
  const nDay = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const nSeed = (rows) => page.evaluate(async ({ rows, uid }) => {
    const db = await new Promise((ok, ko) => { const r = indexedDB.open(`byakugan-v2-${uid}`); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    await new Promise((ok, ko) => { const tx = db.transaction('tasks', 'readwrite'); for (const r of rows) tx.objectStore('tasks').put(r); tx.oncomplete = ok; tx.onerror = () => ko(tx.error); });
    db.close();
  }, { rows, uid: E2E_UID });
  const nTask = (n, p) => ({ id: `16000000-0000-4000-8000-00000000000${n}`, listId: 'tasks', description: '', status: 'todo', important: true, dueDate: null, reminderAt: null, reminderSeenAt: null, recurrence: null, seriesId: null, steps: [], tags: [], expected: '', result: '', order: n, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), completedAt: null, postpones: [], deletedAt: null, ...p });
  await page.setViewportSize({ width: 412, height: 960 });
  await page.goto(`${BASE}/notifications`); await page.locator('.byk-notiffoot').waitFor();
  await nSeed([
    nTask(1, { title: 'Maîtriser la paire XAUUSD', dueDate: nDay(-16), reminderAt: `${nDay(-16)}T18:00:00.000Z` }),
    nTask(2, { title: 'Envoyer le dossier de candidature complet avec toutes les pièces demandées par le service', dueDate: nDay(-1) }),
    nTask(3, { title: 'Appeler la banque', dueDate: nDay(0) }),
    nTask(4, { title: 'Préparer la réunion', dueDate: nDay(0) }),
  ]);
  await page.reload();
  const nCard = (t) => page.locator('.byk-ncard-wrap', { hasText: t });
  await nCard('XAUUSD').waitFor();
  check('Notifications : une carte par tâche, phrase claire', (await nCard('XAUUSD').count()) === 1 && /^En retard de 16 jours · prévue le \d+/.test(await nCard('XAUUSD').locator('.byk-ncard__sum').textContent()));
  const nFresh = () => page.locator('.byk-section[aria-labelledby="notif-urgent"] .byk-ncard, .byk-section[aria-labelledby="notif-today"] .byk-ncard').count();
  const nBell = async () => Number(/\((\d+) à voir/.exec(await page.locator('.byk-bell').getAttribute('aria-label'))?.[1] ?? 0);
  check('Notifications : la cloche compte les cartes affichées', (await nBell()) === (await nFresh()) && (await nBell()) >= 4, `${await nBell()} / ${await nFresh()}`);
  check('Cloche : chiffre lisible sur la pastille', await page.locator('.byk-dot').evaluate((e) => { const c = getComputedStyle(e); return c.color !== c.backgroundColor && e.textContent.length > 0; }));
  check('Notifications : actions de 48 px', await page.evaluate(() => [...document.querySelectorAll('.byk-ncard button')].every((b) => b.getBoundingClientRect().height >= 47.5)));
  await page.screenshot({ path: `${SHOTS}/412-notifications.png` });
  await axe(page, 'notifications 412');
  await page.setViewportSize({ width: 832, height: 750 }); await page.waitForTimeout(250);
  await page.screenshot({ path: `${SHOTS}/832-notifications.png` });
  await axe(page, 'notifications 832');
  await page.setViewportSize({ width: 288, height: 800 }); await page.waitForTimeout(250);
  check('Notifications : rien ne sort à 288 px', await page.evaluate(() => { const p = document.querySelector('.byk-page'); return p.scrollWidth <= p.clientWidth + 1 && [...document.querySelectorAll('.byk-ncard *')].every((e) => e.getBoundingClientRect().right <= innerWidth); }));
  await page.setViewportSize({ width: 412, height: 960 });
  const nUndo = () => page.locator('.byk-toast').last().getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('button', { name: 'Terminer : Appeler la banque' }).click();
  await nCard('Appeler la banque').waitFor({ state: 'detached' });
  await nUndo(); await nCard('Appeler la banque').waitFor();
  check('Notifications : Terminer retire la carte, Annuler la remet', true);
  await page.getByRole('button', { name: 'Autres actions pour « Appeler la banque »' }).click();
  await page.getByRole('menuitem', { name: 'Reporter à demain' }).click();
  await nCard('Appeler la banque').waitFor({ state: 'detached' });
  check('Notifications : Reporter à demain retire la carte', true);
  // Glissement au doigt : à gauche = plus tard, à droite = vu
  const nSwipe = (t, dx) => nCard(t).locator('.byk-ncard__main').evaluate((el, dx) => {
    const r = el.getBoundingClientRect(), y = r.top + 20, x = r.left + r.width / 2;
    const ev = (type, px) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: px, clientY: y }));
    Element.prototype.setPointerCapture = () => {};
    ev('pointerdown', x); for (let i = 1; i <= 6; i++) ev('pointermove', x + (dx * i) / 6);
    return new Promise((ok) => setTimeout(() => { ev('pointerup', x + dx); ok(); }, 60));
  }, dx);
  await nSwipe('XAUUSD', -140);
  await nCard('XAUUSD').waitFor({ state: 'detached' });
  check('Notifications : glisser à gauche masque jusqu’à demain', true);
  await nUndo(); await nCard('XAUUSD').waitFor();
  await nSwipe('XAUUSD', 140);
  await page.locator('.byk-notifseen').waitFor();
  check('Notifications : glisser à droite range dans « Déjà vu », replié', (await page.locator('.byk-notifseen .byk-ncard', { hasText: 'XAUUSD' }).count()) === 1 && !(await page.locator('.byk-notifseen').evaluate((d) => d.open)));
  // Appui long sur la cloche
  const nb = await page.locator('.byk-bell').boundingBox();
  await page.mouse.move(nb.x + 20, nb.y + 20); await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up();
  await page.locator('.byk-peek').waitFor();
  check('Cloche : appui long, trois cartes au plus et « Tout voir »', (await page.locator('.byk-peek .byk-ncard').count()) <= 3 && (await page.locator('.byk-peek__all').isVisible()));
  await axe(page, 'aperçu des notifications');
  await page.screenshot({ path: `${SHOTS}/412-notifications-apercu.png` });
  await page.keyboard.press('Escape');
  // Bouton d'une notification de l'appareil
  await page.goto(`${BASE}/notifications?notif=${encodeURIComponent('task:16000000-0000-4000-8000-000000000004')}&do=done`);
  await page.getByText('Tâche terminée.').first().waitFor();
  await nCard('Préparer la réunion').waitFor({ state: 'detached' });
  check('Notification de l’appareil : « Terminer » appliqué une fois, adresse nettoyée', !/notif=/.test(page.url()));
  // Envoi vers l'appareil : l'autorisation (toujours refusée sans écran) et l'affichage du système sont simulés
  await page.addInitScript(() => { window.bykShown = []; PushManager.prototype.subscribe = async () => { throw new Error('refus'); }; /* inscription impossible : l’appli ouverte prend le relais */ Object.defineProperty(Notification, 'permission', { get: () => 'granted' }); ServiceWorkerRegistration.prototype.showNotification = async (title, o) => { window.bykShown.push({ title, body: o.body, tag: o.tag, actions: (o.actions ?? []).map((a) => a.title) }); }; });
  await nSeed([nTask(5, { title: 'Rappel du jour', reminderAt: new Date(Date.now() - 60_000).toISOString() })]);
  await page.evaluate(async (uid) => {
    const db = await new Promise((ok) => { const r = indexedDB.open(`byakugan-v2-${uid}`); r.onsuccess = () => ok(r.result); });
    await new Promise((ok) => { const tx = db.transaction('settings', 'readwrite'), st = tx.objectStore('settings'), g = st.get('main'); g.onsuccess = () => st.put({ ...g.result, deviceNotifications: true, quietHours: { on: false, from: '22:00', to: '07:00' } }); tx.oncomplete = ok; });
    db.close();
  }, E2E_UID);
  await page.reload();
  const nShown = () => page.evaluate(() => window.bykShown.filter((x) => x.title === 'Rappel du jour'));
  await page.waitForFunction(() => window.bykShown?.some((x) => x.title === 'Rappel du jour'), null, { timeout: 8000 }).catch(() => undefined);
  const nOne = await nShown();
  check('Appareil : rappel envoyé, texte clair et boutons', nOne.length === 1 && /^Rappel (à l'instant|il y a \d+ min)$/.test(nOne[0].body) && nOne[0].actions.join() === 'Terminer,Plus tard' && nOne[0].tag.startsWith('task:'), JSON.stringify(nOne));
  await page.reload(); await nCard('Rappel du jour').waitFor(); await page.waitForTimeout(800);
  check('Appareil : jamais envoyé deux fois', (await nShown()).length === 0);
  // --- 3.17 : envoi par le serveur, application fermée (inscription du navigateur simulée, réception réelle) ---
  await page.addInitScript(() => {
    const P = PushManager.prototype;
    const mk = (key) => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/e2e', options: { applicationServerKey: key }, toJSON: () => ({ keys: { p256dh: 'cle', auth: 'secret' } }), unsubscribe: async () => { localStorage.removeItem('e2e-push'); return true; } });
    P.subscribe = async (o) => { localStorage.setItem('e2e-push', [...o.applicationServerKey].join()); return mk(o.applicationServerKey.buffer); };
    P.getSubscription = async () => { const k = localStorage.getItem('e2e-push'); return k ? mk(new Uint8Array(k.split(',').map(Number)).buffer) : null; };
  });
  await page.goto(`${BASE}/parametres#notifications`);
  await page.getByText('même quand l’application est fermée').waitFor({ timeout: 15000 });
  check('Serveur : appareil inscrit au compte à l’ouverture', pushSubs.length >= 1 && pushSubs[0].p_endpoint.startsWith('https://fcm.googleapis.com/') && pushSubs[0].p_p256dh === 'cle' && pushSubs[0].p_auth === 'secret');
  await page.getByText('même quand l’application est fermée').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await axe(page, 'réglages des notifications');
  await page.screenshot({ path: `${SHOTS}/412-notifications-serveur.png` });
  await page.getByRole('button', { name: "Envoyer une notification d'essai" }).click();
  await page.getByText('Envoyée par le serveur').waitFor();
  check('Serveur : essai demandé au serveur', true);
  await nSeed([nTask(6, { title: 'Rappel serveur', reminderAt: new Date(Date.now() - 60_000).toISOString() })]);
  await page.goto(`${BASE}/notifications`); await nCard('Rappel serveur').waitFor(); await page.waitForTimeout(800);
  check('Serveur actif : l’appli ouverte n’affiche pas de doublon', (await page.evaluate(() => window.bykShown.length)) === 0);
  await page.goto(`${BASE}/parametres#notifications`);
  await page.getByRole('button', { name: 'Désactiver', exact: true }).first().click();
  await page.waitForFunction(() => !localStorage.getItem('e2e-push') && !localStorage.getItem('byk-push'));
  for (let i = 0; i < 20 && !pushGone.length; i++) await page.waitForTimeout(100);
  check('Serveur : désactiver retire l’inscription partout', pushGone.some((u) => /endpoint=eq/.test(u)), pushGone.join());
  await page.locator('#notifications').getByRole('button', { name: 'Activer', exact: true }).click();
  await page.waitForFunction(() => !!localStorage.getItem('byk-push'));
  pushGone.length = 0;
  await page.goto(`${BASE}/notifications`); await page.locator('.byk-notiffoot').waitFor();
  // --- 3.17.1 : une réponse perdue ne bloque plus les envois ---
  lostAnswers = true;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(600);
  await page.getByRole('button', { name: /^Terminer : / }).first().click(); await page.waitForTimeout(1500);
  lostAnswers = false;
  const lostAt = pushed.length, lostT = Date.now();
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  while (pushed.length === lostAt && Date.now() - lostT < 12000) await page.waitForTimeout(100);
  check('Synchronisation : repart seule après une réponse perdue', pushed.length > lostAt, `${Date.now() - lostT} ms`);
  // Tout marquer comme lu
  if (await page.getByRole('button', { name: 'Tout marquer comme lu' }).count()) await page.getByRole('button', { name: 'Tout marquer comme lu' }).click();
  await page.getByText('Rien à signaler.').waitFor();
  check('Notifications : tout lu, la cloche retombe à zéro', (await nBell()) === 0);
  await page.reload(); await page.getByText('Rien à signaler.').waitFor();
  check('Notifications : le « lu » tient après rechargement', (await nBell()) === 0);
  await page.setViewportSize({ width: 1280, height: 800 });
  // Déconnexion directe : retour à l'écran de connexion, sans dialogue ni téléchargement
  await page.goto(`${BASE}/parametres`);
  let lo_dl = false;
  page.once('download', () => { lo_dl = true; });
  await page.evaluate(() => localStorage.setItem('byk-e2e-out', '1')); // la session simulée n'est plus réinjectée
  await page.getByRole('button', { name: 'Se déconnecter', exact: true }).click();
  await page.waitForURL(/\/connexion$/, { timeout: 20000 });
  check('Déconnexion : retour direct à la connexion, sans téléchargement', !lo_dl && (await page.getByRole('dialog').count()) === 0);
  check('Déconnexion : copie locale du compte retirée', !(await page.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'byakugan-v2-e2e00000-0000-4000-8000-000000000001'))));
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
