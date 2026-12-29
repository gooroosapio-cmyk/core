// Parcours « Projets » (3.18), indépendant de run.mjs : les deux peuvent tourner en même temps.
// Usage : npm run build && npm run test:e2e:projets   (port 4180)
process.env.BYK_PORT ??= '4180';
const { axe, BASE, check, chromium, finish, mockAccount, pushed, SHOTS, waitServer } = await import('./lib.mjs');

try {
  await waitServer();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 960 }, deviceScaleFactor: 2, locale: 'fr-FR', timezoneId: 'Africa/Abidjan' });
  await ctx.addInitScript(() => { try { localStorage.setItem('byk-pro-prompted', 'e2e'); localStorage.setItem('byk-welcomed', '1'); } catch { /* */ } });
  await mockAccount(ctx);
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const btn = (name, exact = true) => page.getByRole('button', { name, exact });
  const tab = async (name) => { await page.getByRole('tab', { name, exact: true }).click(); await page.waitForFunction((n) => document.querySelector('.byk-pjtabs .is-on')?.textContent === n, name); };
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const add = async (text) => { const q = page.getByRole('textbox', { name: 'Ajouter une tâche au projet' }); if (!(await q.isVisible())) await page.locator('.byk-fab').click(); await q.fill(text); await q.press('Enter'); };

  // --- Préparation : une liste existante et une ressource, comme dans la vraie application ---
  await page.goto(BASE);
  await page.getByRole('heading', { name: 'Ma journée' }).waitFor();
  await btn('Ouvrir la navigation').click();
  await btn('Nouvelle liste').click();
  await page.getByPlaceholder(/Ex\./).fill('Vidéo storytelling');
  await btn('Créer la liste').click();
  await page.getByRole('heading', { name: /Vidéo storytelling/ }).waitFor();

  // --- Écran vide, puis la liste devient un projet ---
  await page.goto(`${BASE}/projets`);
  await page.getByText('Aucun projet', { exact: true }).waitFor();
  check('Projets : la liste existante est proposée, jamais convertie d’office', await page.getByText('1 liste à examiner').isVisible());
  await btn('Voir').click();
  await btn('En faire un projet').click();
  await page.getByText('1 liste est devenue un projet').waitFor({ timeout: 3000 }).catch(() => undefined);
  await btn('Terminer').click();
  check('Projets : la liste validée devient une carte', await btn('Ouvrir le projet Vidéo storytelling').waitFor().then(() => true, () => false));

  // --- Nouveau projet ---
  await btn('Nouveau projet').click();
  let dlg = page.getByRole('dialog', { name: 'Nouveau projet' });
  await dlg.getByRole('button', { name: 'Créer le projet' }).click();
  check('Nouveau projet : le nom est demandé', await dlg.getByRole('alert').isVisible());
  await dlg.getByLabel('Nom').fill('Lancer ma formation');
  await dlg.getByLabel('But, en une phrase (facultatif)').fill('Vivre de mes connaissances');
  await dlg.getByLabel('Début').fill(day(-20));
  await dlg.getByLabel('Échéance').fill(day(40));
  await dlg.getByRole('button', { name: 'Icône 🎓' }).click();
  await axe(page, 'nouveau projet');
  await dlg.getByRole('button', { name: 'Créer le projet' }).click();
  await page.waitForURL(/\/projets\/[\w-]+$/);
  await page.locator('.byk-pjtabs').waitFor();
  const url = page.url();
  check('Fiche : prochaine action demandée quand il n’y a aucune tâche', await page.getByText('Aucune prochaine action').isVisible());

  // --- Tâches ---
  await tab('Tâches');
  for (const t of ['Écrire le plan', 'Enregistrer la leçon 1', 'Publier']) { await add(t); await btn(`Ouvrir « ${t} »`).waitFor(); }
  await page.keyboard.press('Escape');
  await btn('Actions pour « Enregistrer la leçon 1 »').click();
  await page.getByRole('menuitem', { name: 'En faire la prochaine action' }).click();
  await page.getByText('Prochaine action choisie.').waitFor();
  await page.getByRole('checkbox', { name: 'Terminer « Écrire le plan »' }).click();
  await page.getByText('33 % · 1/3 tâches').waitFor();
  check('Tâches : créées dans le projet, avancement calculé', true);
  await btn('Actions pour « Publier »').click();
  await page.getByRole('menuitem', { name: 'Ajouter à Ma journée' }).click();
  await page.getByText('Ajoutée à Ma journée.').waitFor();
  await tab('Vue 360');
  check('Vue 360 : prochaine action choisie', /Enregistrer la leçon 1/.test(await page.locator('.byk-pjfocus').textContent()));

  // --- Ressource créée sans quitter le projet ---
  await tab('Ressources');
  await btn('Nouvelle').click();
  dlg = page.getByRole('dialog');
  await dlg.getByLabel(/^Nom/).first().fill('ChatGPT');
  await dlg.getByRole('button', { name: /^(Créer|Enregistrer|Ajouter)/ }).last().click();
  check('Ressources : créée et reliée sans quitter le projet', await btn('Retirer ChatGPT du projet').waitFor().then(() => true, () => false));

  // --- Budget ---
  await tab('Budget');
  await btn('Prévu').click();
  dlg = page.getByRole('dialog', { name: 'Budget prévu' });
  await dlg.getByLabel('Montant').fill('100 000');
  await dlg.getByRole('button', { name: 'Enregistrer' }).click();
  await dlg.waitFor({ state: 'detached' });
  await btn('Dépense').click();
  dlg = page.getByRole('dialog');
  check('Budget : la dépense est déjà rattachée au projet', (await dlg.getByLabel('Projet (facultatif)').evaluate((s) => s.selectedOptions[0].textContent)) === 'Lancer ma formation');
  await dlg.getByLabel(/^Montant/).fill('30000');
  await dlg.getByLabel(/^Libellé|^Nom|^Description/).first().fill('Micro').catch(() => undefined);
  await axe(page, 'dépense du projet');
  await dlg.getByRole('button', { name: 'Enregistrer' }).click();
  await dlg.waitFor({ state: 'detached' });
  const figures = (await page.locator('.byk-pjbudget dl').textContent()).replace(/\s/g, '');
  check('Budget : prévu, investi, reste', /Prévu100000.*Investi30000.*Reste70000/.test(figures), figures);

  // --- Personnes ---
  await tab('Personnes');
  await btn('Ajouter').click();
  dlg = page.getByRole('dialog', { name: 'Ajouter une personne' });
  await dlg.getByLabel('Nom').fill('Moussa Traoré');
  await dlg.getByLabel('Rôle dans ce projet').fill('Graphiste');
  await dlg.getByLabel("Ce que j'attends").fill('Trois propositions de logo');
  await dlg.getByLabel('Relancer le').fill(day(0));
  await dlg.getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByText(/À relancer aujourd/).waitFor();
  check('Personnes : rôle, attente et relance', await page.getByText('Attendu : Trois propositions de logo').isVisible());

  // --- Domaines ---
  await tab('Domaines');
  check('Domaines : base commune de 6', (await page.locator('.byk-pjdom').count()) === 6);
  const dom = page.locator('.byk-pjdom', { hasText: 'Identité visuelle' });
  await dom.locator('summary').click();
  await dom.getByRole('button', { name: 'Lien', exact: true }).click();
  await dom.getByLabel('Adresse du lien').fill('https://www.canva.com/design/abc');
  await dom.getByLabel('Nom du lien').fill('Charte graphique');
  await dom.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await dom.getByRole('link', { name: /Charte graphique/ }).waitFor();
  await dom.locator('input[type=file]').setInputFiles({ name: 'logo.svg.txt', mimeType: 'text/plain', buffer: Buffer.from('logo') });
  await dom.getByText('1 fichier · 1 lien').waitFor();
  await dom.locator('label', { hasText: 'Prêt' }).click();
  await dom.locator('.byk-pjdom__st.is-done').waitFor();
  check('Domaines : lien, fichier et état', true);
  const legal = page.locator('.byk-pjdom', { hasText: 'Juridique' });
  await legal.locator('summary').click();
  await legal.getByRole('button', { name: 'Masquer' }).click();
  await page.locator('.byk-pjhidden', { hasText: 'Juridique' }).waitFor();
  check('Domaines : masquer est réversible', (await page.locator('.byk-pjdom').count()) === 5);

  // --- Aucun débordement, contraste, captures ---
  for (const x of await page.locator('.byk-toast button[aria-label]').all()) await x.click().catch(() => undefined);
  await tab('Vue 360');
  for (const [w, h] of [[280, 650], [360, 780], [412, 960], [832, 750], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    const bad = [];
    for (const t of ['Vue 360', 'Tâches', 'Ressources', 'Budget', 'Personnes', 'Domaines', 'Liens']) {
      await tab(t); await page.waitForTimeout(120);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth + Math.max(0, ...[...document.querySelectorAll('.byk-page, .byk-view')].map((e) => e.scrollWidth - e.clientWidth)));
      if (over > 1) bad.push(`${t} +${over}`);
      if (w === 360) await axe(page, `projet, ${t}`);
      if (process.env.BYK_ALL && (w === 280 || w === 1280)) await page.screenshot({ path: `${process.env.BYK_ALL}/${w}-${t.replace(' ', '')}.png` });
    }
    await tab('Vue 360');
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${SHOTS}/${w}-projet.png` });
    check(`Fiche ${w} px : aucun débordement`, !bad.length, bad.join(', '));
  }
  const small = await page.evaluate(() => [...document.querySelectorAll('.byk-pjtile, .byk-pjnext__txt, .byk-pjfocus .byk-check')].filter((e) => e.getBoundingClientRect().height < 47.5).length);
  check('Fiche : cibles tactiles de 48 px', small === 0);

  // --- Les quatre affichages ---
  await page.goto(`${BASE}/projets`);
  await btn('Ouvrir le projet Lancer ma formation').waitFor();
  for (const [w, h] of [[280, 650], [412, 960], [832, 750], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const [name, sel, file] of [['Cartes', '.byk-pjgrid', 'cartes'], ['Colonnes', '.byk-pjboard', 'colonnes'], ['Tableau', '.byk-pjtable', 'tableau'], ['Frise', '.byk-pjline', 'frise']]) {
      await page.getByRole('tab', { name, exact: true }).click();
      await page.locator(sel).waitFor();
      await page.waitForTimeout(200);
      const over = await page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.byk-page, .byk-view')].map((e) => e.scrollWidth - e.clientWidth)));
      check(`Projets en ${name.toLowerCase()}, ${w} px : aucun débordement`, over <= 1, String(over));
      if (w === 412) await axe(page, `projets, ${file}`);
      if (w !== 832) await page.screenshot({ path: `${SHOTS}/${w}-projets-${file}.png` });
    }
  }

  // --- Colonnes : changer d'état au menu et à la souris ---
  await page.getByRole('tab', { name: 'Colonnes', exact: true }).click();
  await btn("Changer l'état de Vidéo storytelling").click();
  await page.getByRole('menuitem', { name: 'Passer à « En pause »' }).click();
  await page.getByRole('region', { name: 'En pause' }).getByText('Vidéo storytelling').waitFor();
  await page.locator('.byk-pjcol__item', { hasText: 'Vidéo storytelling' }).dragTo(page.getByRole('region', { name: 'Idée' }));
  check('Colonnes : menu et glisser-déposer', await page.getByRole('region', { name: 'Idée' }).getByText('Vidéo storytelling').waitFor({ timeout: 4000 }).then(() => true, () => false));
  await page.reload();
  check('Projets : l’affichage choisi est retenu', await page.locator('.byk-pjboard').waitFor().then(() => true, () => false));
  await page.getByRole('tab', { name: 'Cartes', exact: true }).click();

  // --- Revue ---
  await btn('Options des projets').click();
  await page.getByRole('menuitem', { name: 'Faire la revue' }).click();
  await page.getByRole('dialog', { name: 'Revue · 1 sur 1' }).waitFor();
  await axe(page, 'revue');
  await btn('Vu, terminer').click();
  await page.getByText('Revue terminée.').waitFor();
  await btn('Fermer').last().click();
  check('Revue : un projet à la fois, jusqu’au bout', true);

  // --- Liens retour dans les autres modules ---
  await page.goto(BASE);
  await btn('Ouvrir « Publier »').waitFor();
  check('Ma journée : la tâche du projet y est, avec le nom du projet', await page.locator('.byk-task', { hasText: 'Publier' }).getByText('Lancer ma formation').count() > 0);
  await btn('Ouvrir « Publier »').click();
  await btn('Lancer ma formation').first().waitFor();
  check('Tâche : lien vers son projet', true);
  await page.goto(`${BASE}/notifications`);
  await page.getByText(/[Rr]elancer Moussa/).first().waitFor();
  await page.getByRole('button', { name: /Ouvrir le projet/ }).first().click();
  check('Notifications : la relance ouvre le projet', await page.waitForURL(/\/projets\//, { timeout: 4000 }).then(() => true, () => false));
  await page.goto(`${BASE}/ressources`);
  await btn(/^Coffre/, false).last().click();
  await page.waitForURL(/\/coffre$/);
  await btn('Retour aux ressources').click();
  await page.waitForURL(/\/ressources$/);
  check('Coffre : accessible depuis Ressources, retour compris', true);
  await page.goto(`${BASE}/ressources/materielles`);
  await page.getByText('ChatGPT').first().click();
  await page.getByRole('region', { name: 'Projets qui l’utilisent' }).getByText('Lancer ma formation').waitFor();
  check('Ressource : montre les projets qui l’utilisent', true);
  await page.goto(`${BASE}/tableau-de-bord`);
  await page.getByRole('heading', { name: /^Projets/ }).waitFor();
  check('Tableau de bord : avancement des projets', await page.locator('.byk-pjdash').getByText('Lancer ma formation').isVisible());
  await page.goto(`${BASE}/recherche`);
  await page.getByRole('searchbox').or(page.locator('input[type=search], .byk-main input')).first().fill('Moussa');
  await page.getByText('Projet · en cours').waitFor();
  check('Recherche : le projet se trouve par une personne', true);

  // --- Suppression : rien d'autre ne disparaît ---
  await page.goto(url);
  await btn('Options du projet').click();
  await page.getByRole('menuitem', { name: 'Supprimer…' }).click();
  dlg = page.getByRole('dialog', { name: 'Supprimer le projet ?' });
  await dlg.getByRole('checkbox').waitFor();
  check('Suppression : bloquée tant que l’effacement des fichiers n’est pas accepté', await dlg.getByRole('button', { name: 'Supprimer' }).isDisabled());
  await axe(page, 'suppression');
  await dlg.getByRole('checkbox').check();
  await dlg.getByRole('button', { name: 'Supprimer' }).click();
  await page.waitForURL(/\/projets$/);
  await page.goto(`${BASE}/ressources/materielles`);
  check('Suppression : la ressource reste', await page.getByText('ChatGPT').first().waitFor().then(() => true, () => false));

  // --- Thème sombre ---
  await page.goto(`${BASE}/projets`);
  await page.evaluate(() => { document.documentElement.dataset.theme = 'graphite'; document.documentElement.dataset.mode = 'dark'; });
  await page.waitForTimeout(300);
  await axe(page, 'projets, sombre');
  check('Synchronisation : projets et personnes envoyés au compte', ['b3_projects', 'b3_people'].every((t) => pushed.some((o) => o.type === t)));
  check('Aucune erreur console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
} catch (e) {
  check('Exécution', false, `${e.message.split('\n').slice(0, 4).join(' | ')} ${(e.stack.match(/projets\.mjs:\d+/) ?? [''])[0]}`);
} finally {
  finish();
}
