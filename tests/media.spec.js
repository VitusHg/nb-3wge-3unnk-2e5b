// Medienberichte: Link einfügen → Titel/Datum über den Worker ausfüllen, Notiz, Ansicht, Sicherung.
const { test, expect } = require('@playwright/test');
const { openApp, stored, noErrors } = require('./helpers');

const WORKER = 'https://worker.example';

test('Medienbericht mit Titel, Datum und Notiz sichern', async ({ page }) => {
  await page.route(WORKER + '/meta**', (r) => r.fulfill({
    status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ title: 'Unfall auf der B54: Zwei Verletzte', site: 'Musterzeitung', date: '2026-12-01T18:30:00+01:00', description: 'Zwei Fahrzeuge kollidierten.' }),
  }));
  const data = { profile: { displayName: 'Muster Max' }, services: [{ id: 's1', startAt: '2026-12-01T07:00', endAt: '2026-12-01T19:00', vehicle: 'RTW 1', incidents: [{ id: 'i1', alarmCode: 'VU PKW' }] }] };
  const errors = await openApp(page, data, { etb_dp_worker: WORKER, etb_dp_token: 'x'.repeat(40) });
  await page.evaluate(() => { openIncidentDialog('s1', 'i1'); setIncSection('links', true); });
  await page.fill('#inc-link-url', 'https://www.example.org/artikel/123');
  await page.dispatchEvent('#inc-link-url', 'input');
  await page.click('#btn-link-add');
  await expect(page.locator('#md-title')).toHaveValue('Unfall auf der B54: Zwei Verletzte');
  await expect(page.locator('#md-date')).toHaveValue('01.12.2026');
  await expect(page.locator('#md-name')).toHaveValue('Musterzeitung');
  await page.fill('#md-note', 'Unser RTW war als erstes Fahrzeug vor Ort.');
  await page.click('#md-save');
  await page.click('#btn-inc-save');
  await expect.poll(async () => (await stored(page)).services[0].incidents[0].links).toEqual([
    expect.objectContaining({ url: 'https://www.example.org/artikel/123', name: 'Musterzeitung', title: 'Unfall auf der B54: Zwei Verletzte', date: '01.12.2026', note: 'Unser RTW war als erstes Fahrzeug vor Ort.' }),
  ]);
  // Ansicht, Suche, Sicherung
  await page.evaluate(() => openIncidentView('s1', 'i1'));
  await expect(page.locator('#dialog-incident-view .press-view')).toContainText('Unfall auf der B54');
  expect(await page.evaluate(() => searchIncidents('erstes fahrzeug').length)).toBe(1);
  const back = await page.evaluate(() => { const e = JSON.parse(JSON.stringify(toCompatExport())); state.services = []; fromCompatibleImport(e); return state.services[0].incidents[0].links[0]; });
  expect(back).toMatchObject({ title: 'Unfall auf der B54: Zwei Verletzte', note: 'Unser RTW war als erstes Fahrzeug vor Ort.' });
  noErrors(errors);
});

test('ohne Worker: Link wird einfach hinzugefügt, Details über ✎', async ({ page }) => {
  const data = { profile: { displayName: 'Muster Max' }, services: [{ id: 's1', startAt: '2026-12-01T07:00', endAt: '2026-12-01T19:00', vehicle: 'RTW 1', incidents: [{ id: 'i1', alarmCode: 'Brand' }] }] };
  const errors = await openApp(page, data);
  await page.evaluate(() => { openIncidentDialog('s1', 'i1'); setIncSection('links', true); });
  await page.fill('#inc-link-url', 'https://www.example.org/bericht');
  await page.dispatchEvent('#inc-link-url', 'input');
  await page.click('#btn-link-add');
  await expect(page.locator('.media-ov')).toHaveCount(0);
  await page.click('#inc-media [data-link-edit="0"]');
  await page.fill('#md-title', 'Brand in Wohnhaus');
  await page.click('#md-save');
  await expect(page.locator('#inc-media .press-card')).toContainText('Brand in Wohnhaus');
  noErrors(errors);
});
