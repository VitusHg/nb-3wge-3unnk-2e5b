// Tagesdienstplan: Plätze in Reihenfolge (Fahrer:in zuerst), Warnung ohne Fahrer:in, Änderungsverlauf.
// Alle Namen sind erfunden.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

test('Tagesdienstplan: Fahrer:in vor Sanitäter:in, Fahrzeug ohne Fahrer:in wird gewarnt; Verlauf gegliedert', async ({ page }, info) => {
  const errors = await openApp(page);
  const r = await page.evaluate(() => {
    const FAHRER = 'EinsatzfahrerIn RTW/SEW bis 3.5 t', RS = 'RettungssanitäterIn';
    const row = (o) => ({ g: 'Rettungsdienst', u: 'RTW', nr: '', s: '18:00', e: '06:00', crew: [], open: [], self: '', loc: [], note: '', ...o });
    const mk = (rows, at) => ({ etb: 'tdp', station: 'Musterstadt', date: '2026-12-10', title: 'x', at, rows });
    const v2 = [
      row({ u: 'RTW', nr: '1611', s: '08:00', e: '18:00', crew: ['Muster Max'], open: [FAHRER], self: 'Muster Max' }),
      row({ u: 'RTW', nr: '1635', crew: ['Beispiel Anna', 'Probe Paul'] }),
      row({ u: 'RTW', nr: '1613', crew: ['Test Tina'], open: [RS] }),
      row({ u: 'RTW 5,5t', nr: '1679', s: '17:30', open: [FAHRER.replace('3.5', '5.5'), RS], note: 'Durchfahrer, WT1/2/3' }),
      row({ u: 'JUM', nr: '1630', crew: ['Demo Dora'] }),
      row({ u: 'AMB', s: '18:00', e: '22:00', crew: ['Fiktiv Fritz'] }),
    ];
    const v1 = v2.slice(0, 5).map((x) => ({ ...x }));
    v1[0] = { ...v1[0], crew: ['Probe Paul', 'Muster Max'], open: [] };
    v1[1].nr = ''; v1[2].nr = ''; v1[4].nr = '';
    v1[3] = { ...v1[3], s: '18:00', note: '' };
    v1[1] = { ...v1[1], crew: ['Beispiel Anna'], open: [RS] };
    recordPortalPlan(cleanTdpDay(mk(v1, Date.now() - 3600e3)));
    const rec = recordPortalPlan(cleanTdpDay(mk(v2, Date.now())));
    openPortalPlanView(rec.key);
    const self = rec.entry.rows[0];
    return { order: tdpSlots(self).map((x) => x.n || x.q), noDriver: tdpNoDriver(self), selfChange: rec.changes.filter((c) => c.self).map((c) => c.t),
      // Reihenfolge aus dem Portal (pos) hat Vorrang
      pos: tdpSlots(cleanTdpDay(mk([row({ crew: ['A B'], open: [RS], pos: 'co' })], 1)).rows[0]).map((x) => x.n || x.q) };
  });
  expect(r.order).toEqual(['EinsatzfahrerIn RTW/SEW bis 3.5 t', 'Muster Max']);
  expect(r.noDriver).toBe(true);
  expect(r.selfChange.some((t) => /keine:n Fahrer:in mehr/.test(t))).toBe(true);
  expect(r.pos).toEqual(['A B', 'RettungssanitäterIn']);
  const ov = page.locator('.ppv-ov');
  const me = ov.locator('.pi-row.is-self');
  await expect(me.locator('.pi-slot.is-crit')).toHaveText('Fahrer:in fehlt');
  expect(await page.evaluate(() => tdpWarnHtml(state.portalPlans[Object.keys(state.portalPlans)[0]].rows[0]))).toContain('ohne Fahrer:in');
  await expect(me.locator('.pi-crew')).toHaveText('Fahrer:in fehlt, Muster Max');
  await expect(ov.locator('.pi-row').nth(2).locator('.pi-crew')).toHaveText('Test Tina, RS fehlt');
  // ganz leeres Fahrzeug: Plätze in voller Länge, keine Warnung
  await expect(ov.locator('.pi-row').nth(3).locator('.pi-slot.is-crit, .pi-slot.is-warn')).toHaveCount(0);
  await expect(ov.locator('.pi-row').nth(3).locator('.pi-crew')).toHaveText('EinsatzfahrerIn RTW/SEW bis 5.5 t, RettungssanitäterIn');
  // Verlauf: ein Stand, Nummernvergaben gebündelt, Zeitänderung als Marke
  await expect(ov.locator('.pd-stand')).toHaveCount(1);
  await expect(ov.locator('.pd-item.is-nr .pc')).toHaveCount(2);
  await expect(ov.locator('.pc-time')).toContainText('18:00–06:00 → 17:30–06:00');
  await expect(ov.locator('.pd-tag.is-add')).toHaveCount(1);
  await page.waitForTimeout(400);
  await ov.locator('.pi-box').screenshot({ path: test.info().outputPath(`tdp-${info.project.name}.png`) });
  noErrors(errors);
});

test('Dienstansicht: eine Knopfleiste, Tagesdienstplan öffnet als Popup', async ({ page }, info) => {
  const data = require('./helpers').sampleState();
  data.dienststellen = [{ name: 'Musterstadt', deptId: '4711' }];
  const errors = await openApp(page, data);
  await page.evaluate(() => {
    const row = (o) => ({ g: 'RD', u: 'RTW', nr: '', s: '07:00', e: '19:00', crew: [], open: [], self: '', loc: [], note: '', ...o });
    const mk = (rows, at) => ({ etb: 'tdp', station: 'Musterstadt', date: '2026-12-01', title: 'x', at, rows });
    recordPortalPlan(cleanTdpDay(mk([row({ nr: '1', crew: ['Beispiel Anna', 'Muster Max'], self: 'Muster Max' })], Date.now() - 7200e3)));
    recordPortalPlan(cleanTdpDay(mk([row({ nr: '1', crew: ['Muster Max'], open: ['EinsatzfahrerIn RTW'], self: 'Muster Max' }), row({ u: 'KTW', nr: '2', crew: ['Probe Paul'] })], Date.now())));
    switchTab('dienste'); openServiceDetail('s1');
  });
  const chips = page.locator('.dv-chips .dv-chip');
  await expect(chips).toHaveCount(3); // Dienstplan · Tagesdienstplan · Neu übernehmen (Verlauf nur mit Dienstplan-Abo)
  await expect(page.locator('.dv-chips .dv-chip.is-tdp')).toHaveClass(/is-warn/);
  await expect(page.locator('.pi-saved')).toHaveCount(0);
  // alle Knöpfe in einer Zeile
  const tops = await chips.evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().top)))].length);
  expect(tops).toBe(1);
  await page.locator('.dv-chips').screenshot({ path: test.info().outputPath(`chips-${info.project.name}.png`) });
  await page.locator('.dv-chips .dv-chip.is-tdp').click();
  const ov = page.locator('.svt-ov');
  await expect(ov.locator('.pi-msg.is-warn')).toContainText('kein:e Fahrer:in');
  await expect(ov.locator('.pi-row')).toHaveCount(2);
  await expect(ov.locator('.pd-stand')).toHaveCount(1);
  await page.waitForTimeout(400);
  await page.screenshot({ path: test.info().outputPath(`svt-${info.project.name}.png`) });
  page.once('dialog', (d) => d.accept());
  await ov.locator('[data-pd-svc-log]').click();
  await expect(page.locator('.svt-ov')).toHaveCount(0);
  await expect(page.locator('.dv-chips .dv-chip.is-tdp em')).toHaveText('⚠');
  noErrors(errors);
});

test('Fahrzeugname aus dem Tagesdienstplan: Typ ohne Tonnage + Funknummer', async ({ page }) => {
  const errors = await openApp(page);
  const r = await page.evaluate(() => [
    tdpVehicleName({ u: 'RTW 5,5t', nr: '1643' }), tdpVehicleName({ u: 'RTW', nr: '1638' }), tdpVehicleName({ u: 'AMB', nr: '' }),
    tdpVehicleName({ u: 'RTW 5,5t', nr: '1643' }, 'nr'), vehNoTons('RTW 5.5 t 1679'),
  ]);
  expect(r).toEqual(['RTW 1643', 'RTW 1638', 'AMB', '1643', 'RTW 1679']);
  noErrors(errors);
});

test('Tagesdienstplan verknüpft das Fahrzeug wie im Tagebuch benannt', async ({ page }) => {
  const errors = await openApp(page);
  const r = await page.evaluate(() => {
    state.services.push({ id: 'sv', startAt: '2026-12-02T07:00', endAt: '2026-12-02T19:00', vehicle: 'RTW 1637', incidents: [] });
    return [tdpVehicleLinkName({ u: 'RTW', nr: '1637' }), tdpVehicleLinkName({ u: 'RTW 5,5t', nr: '1637' }), tdpVehicleLinkName({ u: 'RTW', nr: '1999' })];
  });
  expect(r).toEqual(['RTW 1637', 'RTW 1637', 'RTW 1999']);
  noErrors(errors);
});

test('Änderungsverlauf: Titel nach Komma bleiben beim Namen', async ({ page }) => {
  const errors = await openApp(page);
  const r = await page.evaluate(() => tdpChangeParse({ t: 'RTW 18:00–06:00: + Muster Max + Beispiel Anna, Mag. · offen: x' }).parts
    .concat(tdpChangeParse({ t: 'RTW 18:00–06:00: + Probe Paul, + Test Tina, Dipl.-Ing., − Demo Dora, BA' }).parts));
  const crew = r.filter((p) => p.k === 'crewchg').flatMap((p) => p.list.map((x) => (x.plus ? '+' : '−') + x.n));
  expect(crew).toContain('+Test Tina, Dipl.-Ing.');
  expect(crew).toContain('−Demo Dora, BA');
  expect(crew.some((c) => /^.(g\.|pl\.-Ing\.|)$/.test(c))).toBe(false);
  noErrors(errors);
});
