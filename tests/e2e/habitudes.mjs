// Modifier une habitude (3.20), vue réduite, groupes, tri et favoris (3.21), indépendant des autres parcours. Usage : npm run build && npm run test:e2e:habitudes   (port 4182)
process.env.BYK_PORT ??= '4182';
const { axe, BASE, check, chromium, E2E_UID, finish, mockAccount, SHOTS, waitServer } = await import('./lib.mjs');

try {
  await waitServer();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'fr-FR', timezoneId: 'Africa/Abidjan' });
  await ctx.addInitScript(() => { try { localStorage.setItem('byk-pro-prompted', 'e2e'); localStorage.setItem('byk-welcomed', '1'); } catch { /* */ } });
  await mockAccount(ctx);
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/tracker`);
  await page.getByText('Aucune habitude suivie').waitFor();
  await page.evaluate(async (uid) => {
    const db = await new Promise((ok, ko) => { const r = indexedDB.open(`byakugan-v2-${uid}`); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const now = new Date().toISOString(), day = now.slice(0, 10), t = db.transaction('tasks', 'readwrite');
    const task = (id, title, recurrence) => ({ id, title, listId: 'tasks', description: '', status: 'todo', important: false, dueDate: day, reminderAt: null, reminderSeenAt: null, recurrence, seriesId: id, scheduledFor: day, steps: [], tags: [], expected: '', result: '', order: 1, createdAt: now, updatedAt: now, completedAt: null, postpones: [], deletedAt: null });
    t.objectStore('tasks').put(task('00000000-0000-4000-8000-000000000001', 'Lire dix pages', { kind: 'daily', interval: 1, unit: 'day', mode: 'fixed' }));
    t.objectStore('tasks').put(task('00000000-0000-4000-8000-000000000002', 'Payer le loyer', { kind: 'monthly', interval: 1, unit: 'month', mode: 'fixed', anchorDay: Number(day.slice(8, 10)) }));
    await new Promise((ok) => { t.oncomplete = ok; });
    db.close();
  }, E2E_UID);
  await page.reload();
  const card = (name) => page.locator('.byk-trk__card').filter({ hasText: name });
  await card('Lire dix pages').waitFor();
  const cdp = await ctx.newCDPSession(page);
  const hold = async (loc) => {
    await loc.scrollIntoViewIfNeeded();
    const b = await loc.boundingBox();
    const p = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
    await page.waitForTimeout(700);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const entry = page.getByRole('menuitem', { name: "Modifier l'habitude…" });
  await hold(card('Lire dix pages').locator('.byk-cell:disabled').first());
  check('Appui long sur une case grisée : le menu propose « Modifier »', await entry.waitFor({ timeout: 2000 }).then(() => true, () => false));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  await hold(card('Lire dix pages').locator('.byk-trk__title'));
  check('Appui long sur la carte : « Modifier » est en premier', (await page.getByRole('menuitem').first().innerText()).includes("Modifier l'habitude"));
  await page.waitForTimeout(800);
  await entry.tap();
  const dlg = page.getByRole('dialog', { name: "Modifier l'habitude" });
  await dlg.waitFor();
  check('Formulaire rempli avec la tâche', (await dlg.getByRole('textbox', { name: 'Nom' }).inputValue()) === 'Lire dix pages' && await dlg.getByRole('radio', { name: 'Tous les jours' }).isChecked());
  for (const w of [280, 360, 1280]) {
    await page.setViewportSize({ width: w, height: 780 });
    await page.waitForTimeout(250);
    check(`Formulaire ${w} px : rien ne déborde`, await dlg.evaluate((d) => { const b = d.querySelector('.byk-icopick').parentElement; return b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; }));
    await page.screenshot({ path: `${SHOTS}/${w}-habitude-modifier.png` });
  }
  await page.setViewportSize({ width: 360, height: 780 });
  check('Cibles de 48 px (icônes, couleurs)', await dlg.locator('.byk-icopick button, .byk-toneSw').evaluateAll((l) => l.every((e) => { const r = e.getBoundingClientRect(); return r.width >= 48 && r.height >= 48; })));
  await axe(page, 'modifier une habitude 360');
  await dlg.getByRole('textbox', { name: 'Nom' }).fill('Lecture du soir');
  await dlg.getByRole('button', { name: 'Icône 📖' }).tap();
  await dlg.getByRole('button', { name: 'Couleur ciel' }).tap();
  await dlg.getByRole('button', { name: 'Enregistrer' }).tap();
  await card('Lecture du soir').waitFor();
  check('Carte : nouveau nom, icône et couleur', (await card('Lecture du soir').locator('.byk-trk__badge').innerText()) === '📖' && /byk-tone--ciel/.test(await card('Lecture du soir').getAttribute('class')));
  await card('Lecture du soir').getByRole('button', { name: /comme fait/ }).tap();
  await card('Lecture du soir').locator('.byk-trk__check.is-on').waitFor();
  check('Après pointage : l’occurrence suivante garde les réglages', (await card('Lecture du soir').locator('.byk-trk__badge').innerText()) === '📖' && (await page.locator('.byk-trk__card').count()) === 2);
  await page.reload();
  await card('Lecture du soir').waitFor();
  check('Réglages gardés après rechargement', /byk-tone--ciel/.test(await card('Lecture du soir').getAttribute('class')));
  await page.screenshot({ path: `${SHOTS}/360-habitudes-modifiee.png` });
  await hold(card('Payer le loyer').locator('.byk-trk__title'));
  await page.waitForTimeout(800);
  await entry.tap();
  await dlg.waitFor();
  check('Rythme mensuel : gardé par défaut', await dlg.getByRole('radio', { name: 'Rythme actuel' }).isChecked());
  await dlg.getByRole('button', { name: 'Couleur rose' }).tap();
  await dlg.getByRole('button', { name: 'Enregistrer' }).tap();
  await dlg.waitFor({ state: 'detached' });
  check('Rythme mensuel intact après un changement de couleur', (await card('Payer le loyer').innerText()).includes('Tous les mois') && /byk-tone--rose/.test(await card('Payer le loyer').getAttribute('class')));

  // --- 3.21 : vue réduite, groupes, tri, favoris ---
  await page.evaluate(async (uid) => {
    const db = await new Promise((ok, ko) => { const r = indexedDB.open(`byakugan-v2-${uid}`); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const now = new Date().toISOString(), t = db.transaction('habits', 'readwrite');
    const habit = (id, title, tone, kind, schedule) => ({ id, title, icon: '', tone, kind, schedule, start: now.slice(0, 10), archived: false, order: 1, createdAt: now, updatedAt: now });
    t.objectStore('habits').put(habit('00000000-0000-4000-8000-000000000011', 'Séance de sport avec un titre plutôt long', 'ciel', 'check', { kind: 'days', days: [(new Date().getUTCDay() + 1) % 7] }));
    t.objectStore('habits').put(habit('00000000-0000-4000-8000-000000000012', 'Boire', 'lin', 'check', { kind: 'daily' }));
    await new Promise((ok) => { t.oncomplete = ok; });
    db.close();
  }, E2E_UID);
  await page.reload();
  await card('Boire').waitFor();
  await card('Séance de sport').waitFor();
  const heads = async () => (await page.locator('.byk-trk__gtitle').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()).join(' | ');
  const names = () => page.locator('.byk-trk__name').allInnerTexts();
  const tools = page.getByRole('group', { name: 'Affichage des habitudes' });
  check('Groupes par défaut : du jour, libres', (await heads()) === "Du jour 3 | Libres aujourd'hui 1", await heads());
  await tools.getByRole('button', { name: 'Réduire' }).tap();
  const row = (name) => page.locator('.byk-trk__row').filter({ hasText: name });
  await row('Boire').waitFor();
  check('Vue réduite : une ligne par habitude, sans grille', (await page.locator('.byk-trk__row').count()) === 4 && (await page.locator('.byk-cell').count()) === 0);
  await row('Boire').getByRole('button', { name: 'Marquer « Boire » comme fait' }).tap();
  await row('Boire').locator('.is-on').waitFor();
  check('Vue réduite : cocher pointe le jour, l’ordre ne bouge pas', (await names()).join('|').startsWith('Payer le loyer|Boire|Lecture du soir'), (await names()).join('|'));
  await row('Boire').getByRole('button', { name: 'Annuler le pointage de « Boire »' }).tap();
  await row('Boire').locator('.byk-trk__check:not(.is-on)').waitFor();
  check('Vue réduite : décocher annule', true);
  await hold(row('Séance de sport').locator('.byk-trk__name'));
  await page.waitForTimeout(800);
  await page.getByRole('menuitem', { name: 'Ajouter aux favoris' }).tap();
  await page.locator('.byk-trk__gtitle').filter({ hasText: 'Favoris' }).waitFor();
  await hold(row('Lecture du soir').locator('.byk-trk__name'));
  await page.waitForTimeout(800);
  await page.getByRole('menuitem', { name: 'Ajouter aux favoris' }).tap();
  await row('Lecture du soir').getByRole('img', { name: 'Favori' }).waitFor();
  check('Favoris en tête (habitude et tâche répétée)', (await heads()) === 'Favoris 2 | Du jour 2', await heads());
  await tools.getByRole('combobox', { name: 'Trier les habitudes' }).selectOption('tone');
  await page.locator('.byk-trk__gtitle').filter({ hasText: 'Lin' }).waitFor();
  check('Tri par couleur : favoris puis une couleur après l’autre', (await heads()) === 'Favoris 2 | Rose 1 | Lin 1', await heads());
  for (const w of [280, 360, 412, 1280]) {
    await page.setViewportSize({ width: w, height: 780 });
    await page.waitForTimeout(250);
    check(`Vue réduite ${w} px : rien ne déborde`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.byk-trk__row, .byk-trk__tools')].every((e) => e.scrollWidth <= e.clientWidth + 1)));
    await page.screenshot({ path: `${SHOTS}/${w}-habitudes-reduite.png` });
  }
  await page.setViewportSize({ width: 360, height: 780 });
  check('Barre d’affichage sur une seule ligne à 360 px', (await tools.boundingBox()).height < 60);
  check('Cibles de 48 px (barre et cases)', await page.locator('.byk-trk__tools button, .byk-trk__tools select, .byk-trk__row .byk-trk__check').evaluateAll((l) => l.every((e) => e.getBoundingClientRect().height >= 48)));
  await axe(page, 'habitudes réduites 360');
  await tools.getByRole('button', { name: 'Dégrouper' }).tap();
  await page.locator('.byk-trk__gtitle').first().waitFor({ state: 'detached' });
  await page.reload();
  await row('Boire').waitFor();
  check('Affichage retenu après rechargement', (await heads()) === '' && await tools.getByRole('button', { name: 'Étendre' }).isVisible() && await tools.getByRole('button', { name: 'Grouper', exact: true }).isVisible());
  await tools.getByRole('button', { name: 'Étendre' }).tap();
  await tools.getByRole('button', { name: 'Grouper', exact: true }).tap();
  await card('Boire').locator('.byk-cell').first().waitFor();
  check('Étendre : le suivi des cases revient', (await page.locator('.byk-trk__card').count()) === 4);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/360-habitudes-groupees.png` });
  await axe(page, 'habitudes groupées 360');

  await page.goto(`${BASE}/toutes`);
  check('La tâche porte aussi le nouveau nom', await page.getByText('Lecture du soir').first().waitFor().then(() => true, () => false));
  check('Aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
  await browser.close();
} catch (e) { check('Exécution', false, e.message.replace(/\n/g, ' | ').slice(0, 500)); }
finish();
