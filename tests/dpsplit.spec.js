// Dienstplan am Desktop: Liste links, Ansicht rechts. Mobil bleibt die Kartenliste. Alle Namen sind erfunden.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

async function withPlan(page) {
  await page.evaluate(() => {
    const url = 'https://worker.example';
    lsSet(DP_WORKER_KEY, url); lsSet(DP_TOKEN_KEY, 'x'.repeat(40));
    const d = new Date(); d.setDate(d.getDate() + 1);
    const day = localDateStr(d);
    const iso = (h, add = 0) => { const x = new Date(d); x.setDate(x.getDate() + add); x.setHours(h, 0, 0, 0); return x.toISOString(); };
    const shifts = [
      { uid: 'a', start: iso(6), end: iso(18), summary: 'RTW Tagdienst', location: 'Musterstadt', colleagues: ['Muster Max', 'Beispiel Anna'] },
      { uid: 'b', start: iso(18, 2), end: iso(6, 3), summary: 'KTW Nachtdienst', location: 'Musterstadt', colleagues: ['Probe Paul'] },
    ];
    lsSet(ICS_CACHE_KEY, JSON.stringify({ url, at: Date.now(), shifts }));
    const row = (o) => ({ g: 'Rettungsdienst', u: 'RTW', nr: '', s: '06:00', e: '18:00', crew: [], open: [], self: '', loc: [], note: '', ...o });
    recordPortalPlan(cleanTdpDay({ etb: 'tdp', station: 'Musterstadt', date: day, title: 'x', at: Date.now(), rows: [
      row({ nr: '1611', crew: ['Muster Max'], open: ['EinsatzfahrerIn RTW/SEW bis 3.5 t'], self: 'Muster Max' }),
      row({ nr: '1635', crew: ['Test Tina', 'Demo Dora'] }),
    ] }));
    switchTab('dienstplan');
  });
}

test('Dienstplan: Desktop mit Liste und Ansicht, mobil Karten wie bisher', async ({ page, isMobile }) => {
  const errors = await openApp(page);
  await withPlan(page);
  const cards = page.locator('#dienstplan-container .dp-shift-card');
  await expect(cards).toHaveCount(2);
  const detail = page.locator('#dp-detail');
  if (isMobile) {
    await expect(detail).toBeHidden();
    await expect(cards.first().locator('.btn-dp-import')).toBeVisible();
  } else {
    // nächster Dienst ist vorausgewählt, rechts mit Besatzung und Tagesdienstplan
    await expect(cards.first()).toHaveClass(/is-sel/);
    await expect(cards.first().locator('.btn-dp-import')).toHaveCount(0);
    await expect(cards.first().locator('.dp-flag.is-crit')).toHaveText('⚠ Fahrer:in fehlt');
    await expect(detail.locator('h2')).toHaveText('RTW 1611');
    await expect(detail.locator('.is-crew')).toContainText('Beispiel Anna');
    await expect(detail.locator('.pi-row')).toHaveCount(2);
    await expect(detail.locator('.btn-dp-import')).toBeVisible();
    // Liste und Ansicht nebeneinander
    const l = await page.locator('#dienstplan-container').boundingBox(), r = await detail.boundingBox();
    expect(r.x).toBeGreaterThan(l.x + l.width - 1);
    await cards.nth(1).click();
    await expect(detail.locator('h2')).toHaveText('KTW Nachtdienst');
    await expect(detail).toContainText('noch kein Tagesdienstplan');
    await page.keyboard.press('ArrowUp');
    await expect(detail.locator('h2')).toHaveText('RTW 1611');
    await page.waitForTimeout(300);
    await page.screenshot({ path: test.info().outputPath('dp-split.png') });
  }
  noErrors(errors);
});

test('Tagesdienstplan: Suche und Filter; eigener Dienstplan-Verlauf steht über dem allgemeinen', async ({ page }) => {
  const errors = await openApp(page);
  const key = await page.evaluate(() => {
    const row = (o) => ({ g: 'Rettungsdienst', u: 'RTW', nr: '', s: '06:00', e: '18:00', crew: [], open: [], self: '', loc: [], note: '', ...o });
    const rec = recordPortalPlan(cleanTdpDay({ etb: 'tdp', station: 'Musterstadt', date: '2026-12-10', title: 'x', at: Date.now(), rows: [
      row({ nr: '1611', crew: ['Muster Max'], open: ['RettungssanitäterIn'], self: 'Muster Max', loc: ['Wache'] }),
      row({ nr: '1635', crew: ['Test Tina', 'Demo Dora'], loc: ['Wache'] }),
      row({ u: 'KTW', nr: '1701', s: '07:00', e: '15:00', crew: ['Probe Paul', 'Fiktiv Fritz'], loc: ['Außenstelle'] }),
      row({ u: 'AMB', s: '18:00', e: '22:00', crew: ['Beispiel Anna'], note: 'Veranstaltung', loc: ['Wache'] }),
    ] }));
    openPortalPlanView(rec.key);
    return rec.key;
  });
  const ov = page.locator('.ppv-ov');
  const rows = ov.locator('.pi-row:visible');
  await expect(rows).toHaveCount(4);
  await expect(ov.locator('select[data-tf="typ"] option')).toHaveText(['Alle Typen', 'AMB', 'KTW', 'RTW']);
  await expect(ov.locator('select[data-tf="zeit"] option')).toHaveText(['Alle Zeiten', 'Beginn 06:00', 'Beginn 07:00', 'Beginn 18:00']);
  await ov.locator('[data-tm="self"]').click();
  await expect(rows).toHaveCount(1);
  await ov.locator('[data-tm="open"]').click();
  await expect(rows).toHaveCount(1);
  await ov.locator('[data-tm="all"]').click();
  await ov.locator('select[data-tf="ort"]').selectOption('Wache');
  await expect(rows).toHaveCount(3);
  await ov.locator('.tdp-q input').fill('veranstalt');
  await expect(rows).toHaveCount(1);
  await expect(ov.locator('.tdp-n')).toHaveText('1 von 4');
  await ov.locator('.tdp-reset').click();
  await expect(rows).toHaveCount(4);
  // Person anklicken → Visitenkarte über dem Tagesdienstplan
  await ov.locator('[data-colleague="Probe Paul"]').click();
  await expect(page.getByText('Probe Paul').last()).toBeVisible();
  const top = await page.evaluate(() => { const r = document.querySelector('[data-colleague="Probe Paul"]').getBoundingClientRect(); return document.elementFromPoint(r.x + 2, r.y + 2)?.closest('.ppv-ov') ? 'ppv' : 'other'; });
  expect(top).toBe('other');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await ov.locator('.pi-box').screenshot({ path: test.info().outputPath('tdp-filter.png') });
  noErrors(errors);
});

test('Dienstplan-Ansicht: Mein Verlauf vor dem Tagesdienstplan-Verlauf', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop-Ansicht');
  const errors = await openApp(page);
  await withPlan(page);
  await page.evaluate(() => {
    const s = readIcsCache().shifts[0];
    const h = readDpHistory();
    const k = s.uid;
    h[k] = { uid: k, entries: [{ at: Date.now() - 864e5, type: 'changed', before: { s: +new Date(s.start) - 36e5, e: +new Date(s.end), t: s.summary, l: s.location }, now: { s: +new Date(s.start), e: +new Date(s.end), t: s.summary, l: s.location } }], last: { s: +new Date(s.start), e: +new Date(s.end), t: s.summary, l: s.location } };
    lsSet(DP_HISTORY_KEY, JSON.stringify({ history: h }));
    const c = readIcsCache(); renderDpShifts(c.shifts, document.getElementById('dienstplan-container'));
  });
  const log = page.locator('#dp-detail .svt-log');
  await expect(log.locator('.cp-sub').first()).toContainText('Mein Dienstplan-Verlauf');
  noErrors(errors);
});

test('Dienstplan: vergangene Dienste mit Verlauf im aufklappbaren Bereich', async ({ page, isMobile }) => {
  const errors = await openApp(page);
  await withPlan(page);
  await page.evaluate(() => {
    const d = new Date(); d.setDate(d.getDate() - 3); d.setHours(6, 0, 0, 0);
    const e = new Date(d); e.setHours(18);
    // ICS-Verlauf zu einem Dienst, der nicht mehr im Kalender steht
    lsSet(DP_HISTORY_KEY, JSON.stringify({ history: { old1: { uid: 'old1', entries: [{ at: +d - 864e5, type: 'changed', before: { s: +d - 36e5, e: +e, t: 'RTW Altdienst', l: 'Musterstadt' }, now: { s: +d, e: +e, t: 'RTW Altdienst', l: 'Musterstadt' } }], last: { s: +d, e: +e, t: 'RTW Altdienst', l: 'Musterstadt' } } } }));
    // Tagesdienstplan mit Änderungsverlauf vor einer Woche
    const w = new Date(); w.setDate(w.getDate() - 7);
    const day = localDateStr(w);
    const row = (o) => ({ g: 'Rettungsdienst', u: 'RTW 5,5t', nr: '1643', s: '06:00', e: '18:00', crew: [], open: [], self: '', loc: [], note: '', ...o });
    recordPortalPlan(cleanTdpDay({ etb: 'tdp', station: 'Musterstadt', date: day, title: 'x', at: Date.now() - 9e6, rows: [row({ crew: ['Muster Max'], self: 'Muster Max' })] }));
    recordPortalPlan(cleanTdpDay({ etb: 'tdp', station: 'Musterstadt', date: day, title: 'x', at: Date.now() - 8e6, rows: [row({ crew: ['Muster Max', 'Demo Dora'], self: 'Muster Max' })] }));
    renderDpShifts(readIcsCache().shifts, document.getElementById('dienstplan-container'));
  });
  const past = page.locator('details.dp-past');
  await expect(past.locator('summary')).toContainText('Vergangene Dienste');
  await expect(past.locator('summary em')).toHaveText('2');
  await expect(past.locator('.dp-shift-card').first()).toBeHidden();
  await past.locator('summary').click();
  await expect(past.locator('.dp-shift-summary')).toHaveText(['RTW Altdienst', 'RTW 1643']);
  if (!isMobile) {
    await past.locator('.dp-shift-card').nth(1).click();
    await expect(page.locator('#dp-detail h2')).toHaveText('RTW 1643');
    await expect(page.locator('#dp-detail .pd-stand')).toHaveCount(1);
  }
  noErrors(errors);
});

test('Dienstplan: Suche nach Funkname/Dienststelle/Person, Zeitraum; Liste zeigt höchstens zwei Namen', async ({ page, isMobile }) => {
  const errors = await openApp(page);
  await withPlan(page);
  await page.evaluate(() => {
    const c = readIcsCache();
    c.shifts[0].colleagues = ['Muster Max', 'Beispiel Anna', 'Test Tina'];
    lsSet(ICS_CACHE_KEY, JSON.stringify(c));
    renderDpShifts(c.shifts, document.getElementById('dienstplan-container'));
  });
  const cards = page.locator('#dienstplan-container > .dp-day-group .dp-shift-card');
  await expect(cards).toHaveCount(2);
  if (!isMobile) await expect(cards.first().locator('.is-crew')).toHaveText('👥 Muster Max · Beispiel Anna …');
  await page.locator('#dp-q').fill('probe');
  await expect(cards).toHaveCount(1);
  await expect(cards.first().locator('.dp-shift-summary')).toHaveText('KTW Nachtdienst');
  await expect(page.locator('#dp-q-n')).toHaveText('1 von 2');
  await page.locator('#dp-q').fill('musterstadt rtw');
  await expect(cards).toHaveCount(1);
  await page.locator('#dp-q-reset').click();
  await expect(cards).toHaveCount(2);
  await page.waitForTimeout(300);
  await page.screenshot({ path: test.info().outputPath('dp-filter.png') });
  // Zeitraum: nur morgen
  const d = await page.evaluate(() => { const x = new Date(); x.setDate(x.getDate() + 1); return localDateStr(x); });
  await page.locator('#dp-range').selectOption('custom');
  await page.locator('#dp-from').fill(d);
  await page.locator('#dp-from').dispatchEvent('change');
  await page.locator('#dp-to').fill(d);
  await page.locator('#dp-to').dispatchEvent('change');
  await expect(cards).toHaveCount(1);
  await expect(cards.first().locator('.dp-shift-summary')).toHaveText('RTW 1611');
  noErrors(errors);
});

test('Dienstplan: viele Dienste und ein großes Tagebuch bauen schnell auf', async ({ page, isMobile }) => {
  test.skip(isMobile, 'einmal reicht');
  const errors = await openApp(page);
  const ms = await page.evaluate(async () => {
    const url = 'https://worker.example';
    lsSet(DP_WORKER_KEY, url); lsSet(DP_TOKEN_KEY, 'x'.repeat(40));
    const shifts = [];
    for (let i = 0; i < 60; i++) { const a = new Date(); a.setDate(a.getDate() + i - 10); a.setHours(i % 2 ? 6 : 18, 0, 0, 0);
      shifts.push({ uid: 'u' + i, start: a.toISOString(), end: new Date(+a + 432e5).toISOString(), summary: 'RTW ' + (1600 + i), location: 'Musterstadt', colleagues: ['Muster Max', 'Beispiel Anna', 'Test Tina'] }); }
    lsSet(ICS_CACHE_KEY, JSON.stringify({ url, at: Date.now(), shifts }));
    for (let i = 0; i < 500; i++) { const a = new Date(); a.setDate(a.getDate() - i - 12); state.services.push({ id: 'p' + i, startAt: localDtStr(a), endAt: localDtStr(new Date(+a + 432e5)), vehicle: 'RTW 1611', colleagues: [], incidents: [] }); }
    const box = document.getElementById('dienstplan-container');
    const t0 = performance.now(); renderDpShifts(readIcsCache().shifts, box); return performance.now() - t0;
  });
  expect(ms).toBeLessThan(1500);
  noErrors(errors);
});

test('Dienstplan: Fahrzeugnummer aus dem Tagesdienstplan für noch nicht übernommene Dienste', async ({ page, isMobile }) => {
  const errors = await openApp(page);
  await withPlan(page); // Tagdienst morgen 06–18, du auf RTW 1611
  await expect(page.locator('#dienstplan-container .dp-shift-summary').first()).toHaveText('RTW 1611');
  const r = await page.evaluate(() => {
    const s = readIcsCache().shifts;
    return { v0: dpShiftVehicle(s[0]), v1: dpShiftVehicle(s[1]), feed: buildFeedIcs().includes(`X-ETB-VEH:a|${new Date(s[0].start).getTime()}=RTW%201611`) };
  });
  expect(r).toEqual({ v0: 'RTW 1611', v1: null, feed: true });
  if (!isMobile) await expect(page.locator('#dp-detail h2')).toHaveText('RTW 1611');
  // Übernehmen trägt die Nummer gleich als Fahrzeug ein
  await page.evaluate(() => importShiftToService(readIcsCache().shifts[0]));
  await expect(page.locator('#dialog-service')).toBeVisible();
  expect(await page.evaluate(() => document.querySelector('#dialog-service input[id*="vehicle"], #dialog-service #svc-vehicle')?.value)).toBe('RTW 1611');
  noErrors(errors);
});

test('Start „Demnächst“: nicht übernommener Dienst öffnet den Dienstplan bei genau diesem Dienst', async ({ page, isMobile }) => {
  const errors = await openApp(page);
  await withPlan(page);
  await page.evaluate(async () => { switchTab('home'); await renderHome(); });
  const row = page.locator('#home-container [data-goto-dp]').first();
  await expect(row).toContainText('KTW');
  await page.waitForTimeout(700);
  await row.click();
  await expect.poll(() => page.evaluate(() => activeTab)).toBe('dienstplan');
  const card = page.locator('#dienstplan-container .dp-shift-card').filter({ hasText: 'KTW' });
  await expect(card).toHaveClass(/is-flash/);
  if (!isMobile) await expect(card).toHaveClass(/is-sel/);
  await card.evaluate((c) => c.classList.remove('is-flash'));
  // Plus-Knopf übernimmt weiterhin, ohne den Dienstplan zu öffnen
  await page.evaluate(async () => { switchTab('home'); await renderHome(); });
  await page.waitForTimeout(700);
  await expect(page.locator('#home-container [data-goto-dp] .hm-save').first()).toBeVisible();
  noErrors(errors);
});
