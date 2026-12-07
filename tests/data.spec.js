// Sicherung (Export/Import) und Präsentationsmodus: nichts geht verloren.
const { test, expect } = require('@playwright/test');
const { openApp, stored, noErrors } = require('./helpers');

test('Export und Import behalten alle Einsatzdaten', async ({ page }) => {
  const errors = await openApp(page);
  const back = await page.evaluate(() => {
    const exp = JSON.parse(JSON.stringify(toCompatExport()));
    state.services = [];
    fromCompatibleImport(exp);
    return state.services.find((s) => s.id === 's1').incidents.map((i) => ({ id: i.id, fav: !!i.favorite, times: i.times, to: i.to, ff: i.ff, links: (i.links || []).length, press: (i.press || []).map((p) => p.title) }));
  });
  const i1 = back.find((i) => i.id === 'i1'), i2 = back.find((i) => i.id === 'i2');
  expect(i1.fav).toBe(true);
  expect(i1.times).toMatchObject({ erhalten: '08:10', ort: '08:25' });
  expect(i1.to).toBe('KH Musterstadt');
  expect(i2.ff).toMatchObject({ nr: '12', km: 140 });
  expect(i2.links).toBe(1);
  expect(i2.press).toEqual(['Verkehrsunfall mit zwei Verletzten']);
  noErrors(errors);
});

test('Präsentationsmodus blendet aus, behält aber alles im Speicher', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => { switchTab('einstellungen'); openSettingsPage('darstellung'); });
  await page.locator('#settings-sub label:has(#set-praes)').click();
  expect(await page.evaluate(() => [PRAES, document.documentElement.classList.contains('praes')])).toEqual([true, true]);
  // im Arbeitsstand ausgeblendet …
  const live = await page.evaluate(() => state.services[0].incidents[0]);
  expect(live.times).toEqual({});
  expect(live.to).toBe('');
  // … beim Speichern unverändert
  await page.evaluate(() => { state.services[0].incidents[0].note = 'geändert'; saveState(); });
  const s = await stored(page);
  expect(s.services[0].incidents[0]).toMatchObject({ note: 'geändert', to: 'KH Musterstadt', times: { erhalten: '08:10' } });
  expect(s.services[0].incidents[1].ff).toMatchObject({ km: 140 });
  // ausschalten → wieder sichtbar
  await page.locator('#settings-sub label:has(#set-praes)').click();
  expect(await page.evaluate(() => state.services[0].incidents[0].to)).toBe('KH Musterstadt');
  noErrors(errors);
});
