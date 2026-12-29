// Carte des savoirs (3.18), indépendant des autres parcours. Usage : npm run build && npm run test:e2e:carte   (port 4181)
process.env.BYK_PORT ??= '4181';
const { axe, BASE, check, chromium, E2E_UID, finish, mockAccount, SHOTS, waitServer } = await import('./lib.mjs');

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
  await page.goto(`${BASE}/savoirs`);
  await page.getByRole('tab', { name: 'Carte', exact: true }).click();
  check('Carte vide : une phrase dit quoi faire', await page.getByText('Rien à cartographier').isVisible());
  await page.evaluate(async (uid) => {
    const db = await new Promise((ok, ko) => { const r = indexedDB.open(`byakugan-v2-${uid}`); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const now = new Date().toISOString(), day = now.slice(0, 10), t = db.transaction(['knowledge', 'questions'], 'readwrite');
    const set = [['human', 'Psychologie', ['Biais de confirmation', 'Dissonance cognitive', 'Effet Dunning-Kruger', 'Mémoire de travail']], ['human', 'Santé', ['Sommeil paradoxal', 'Neuroplasticité']], ['human', '', ['Anthropologie']],
      ['world', 'Histoire', ['Empire du Mali', 'Route de la soie', 'Révolution industrielle et transformation des villes européennes']], ['world', 'Mathématiques', ['Loi normale', 'Suite de Fibonacci']],
      ['value', 'Marchés', ['Order block', 'Liquidité', 'Support et résistance', 'Gestion du risque']], ['value', 'Entreprise', ['Proposition de valeur', 'Coût d’acquisition']], ['', '', ['Idée à classer']]];
    let n = 0;
    for (const [domain, category, titles] of set) for (const title of titles) {
      const id = `00000000-0000-4000-8000-0000000000${String(++n).padStart(2, '0')}`;
      t.objectStore('knowledge').put({ id, title, domain, category, tags: [], definition: 'Définition.', explanation: '', examples: '', application: '', sources: '', question: '', answer: '', mastery: n % 3 ? 'learning' : 'mastered', learnedOn: day, originTaskId: null, originNoteId: null, taskIds: [], review: { enabled: n % 5 === 0, j0: day, step: 0, next: n % 5 === 0 ? day : null, retry: false, doneAt: null, cycle: 1 }, archived: false, createdAt: now, updatedAt: now });
    }
    t.objectStore('questions').put({ id: '10000000-0000-4000-8000-000000000001', title: 'Comment fonctionne le cerveau ?', context: '', knowledgeIds: ['01', '04', '06'].map((x) => `00000000-0000-4000-8000-0000000000${x}`), archived: false, order: 1, createdAt: now, updatedAt: now });
    await new Promise((ok) => { t.oncomplete = ok; });
    db.close();
  }, E2E_UID);
  await page.reload();
  const map = page.getByRole('region', { name: 'Carte des savoirs' });
  await map.waitFor();
  check('Carte : onglet mémorisé, toutes les fiches placées', (await map.locator('.byk-kmap__card').count()) === 19 && (await map.locator('.byk-kmap__branch').count()) === 11);
  for (const [w, h] of [[280, 650], [360, 780], [412, 960], [832, 750], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => {
      const bs = [...document.querySelectorAll('.byk-kmap__card, .byk-kmap__branch')].map((e) => ({ t: e.textContent, r: e.getBoundingClientRect() }));
      const hits = [];
      for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const a = bs[i].r, b = bs[j].r; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) hits.push(`${bs[i].t} × ${bs[j].t}`); }
      const v = document.querySelector('.byk-page');
      const m = document.querySelector('.byk-kmap'); return { hits, fits: innerWidth < 340 || m.scrollWidth <= m.clientWidth + 1, over: Math.max(document.documentElement.scrollWidth - innerWidth, v.scrollWidth - v.clientWidth), small: bs.filter((b) => b.r.height < 47.5).length };
    });
    check(`Carte ${w} px : tout tient en largeur, rien ne se chevauche, page sans débordement, cibles de 48 px`, !r.hits.length && r.fits && r.over <= 1 && !r.small, JSON.stringify(r).slice(0, 200));
    if (w === 360) await axe(page, 'carte 360');
    await page.screenshot({ path: `${SHOTS}/${w}-savoirs-carte.png` });
  }
  const psy = map.getByRole('button', { name: /^Psychologie/ });
  await psy.click();
  check('Carte : replier une branche cache ses fiches et montre leur nombre', (await map.locator('.byk-kmap__card').count()) === 15 && /4/.test(await psy.textContent()) && (await psy.getAttribute('aria-expanded')) === 'false');
  await page.reload(); await map.waitFor();
  check('Carte : les branches repliées le restent', (await map.locator('.byk-kmap__card').count()) === 15);
  await page.getByRole('button', { name: 'Tout replier' }).click();
  check('Carte : tout replier', (await map.locator('.byk-kmap__card').count()) === 0);
  await page.getByRole('button', { name: 'Tout déplier' }).click();
  await page.getByRole('button', { name: 'Réduire la carte' }).click();
  check('Carte : zoom', await page.getByRole('button', { name: /^Taille (80|100) %/ }).isVisible());
  await page.getByRole('button', { name: /^Taille/ }).click();
  await page.locator('.byk-kmapbar label', { hasText: 'Par question' }).click();
  await map.getByRole('button', { name: /^Comment fonctionne le cerveau/ }).waitFor();
  check('Carte par question : les fiches sans question restent visibles', await map.getByRole('button', { name: /^Sans grande question/ }).isVisible());
  await page.setViewportSize({ width: 412, height: 960 });
  await page.screenshot({ path: `${SHOTS}/412-savoirs-carte-questions.png` });
  await map.getByRole('button', { name: /^Neuroplasticité/ }).click();
  await page.waitForURL(/\/savoirs\/0/);
  await page.goBack(); await map.waitFor();
  check('Carte : une fiche s’ouvre, le retour ramène à la carte', true);
  await page.evaluate(() => { document.documentElement.dataset.theme = 'graphite'; document.documentElement.dataset.mode = 'dark'; });
  await page.waitForTimeout(300);
  await axe(page, 'carte, sombre');
  check('Aucune erreur console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
} catch (e) {
  check('Exécution', false, `${e.message.split('\n').slice(0, 4).join(' | ')} ${(e.stack.match(/carte\.mjs:\d+/) ?? [''])[0]}`);
} finally {
  finish();
}
