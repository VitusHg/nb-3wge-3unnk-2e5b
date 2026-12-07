// Datenspeicher: Umzug aus localStorage in die Datenbank (IndexedDB), Neuladen, zwei Fenster, Fehlerfall.
const { test, expect } = require('@playwright/test');
const { openApp, ready, stored, noErrors } = require('./helpers');

test('bestehende Daten werden aus localStorage übernommen', async ({ page }) => {
  const errors = await openApp(page, undefined, { etb_theme: 'dark', etb_home_layout: '[]', fremd_app: 'bleibt' });
  const r = await page.evaluate(() => ({ kv: KV_ON, n: state.services.length, name: state.profile.displayName, ls: Object.keys(localStorage).sort() }));
  expect(r.kv).toBe(true);
  expect(r.n).toBe(2);
  expect(r.name).toBe('Muster Max');
  // umgezogen: nur winzige Schalter und fremde Einträge bleiben in localStorage
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).sort())).toEqual(['etb_kv_moved', 'etb_theme', 'fremd_app']);
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  expect(await page.evaluate(() => lsGet('etb_home_layout'))).toBe('[]');
  noErrors(errors);
});

test('Änderungen überstehen ein Neuladen', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => { state.profile.displayName = 'Beispiel Anna'; saveState(); lsSet('etb_test_key', 'eins'); });
  await page.waitForTimeout(200);
  await page.reload(); await ready(page);
  expect(await page.evaluate(() => [state.profile.displayName, lsGet('etb_test_key'), localStorage.getItem('einsatzTagebuchV4')])).toEqual(['Beispiel Anna', 'eins', null]);
  noErrors(errors);
});

test('viele Daten (über 10 MB) werden gespeichert', async ({ page }) => {
  const errors = await openApp(page);
  const ok = await page.evaluate(() => {
    const text = 'Erfundener Text. '.repeat(2500);
    state.services[0].incidents = Array.from({ length: 300 }, (_, i) => ({ id: 'b' + i, alarmCode: 'Probe', press: [{ id: 'q' + i, title: 'Meldung ' + i, text }] }));
    return saveState();
  });
  expect(ok).toBe(true);
  await page.waitForTimeout(1000);
  await page.reload(); await ready(page);
  expect(await page.evaluate(() => state.services[0].incidents.length)).toBe(300);
  noErrors(errors);
});

test('zwei offene Fenster gleichen sich ab', async ({ page, context }) => {
  const errors = await openApp(page);
  const p2 = await context.newPage();
  await p2.goto('./'); await ready(p2);
  await p2.evaluate(() => { state.profile.displayName = 'Probe Paul'; saveState(); });
  await expect.poll(() => page.evaluate(() => state.profile.displayName)).toBe('Probe Paul');
  // Fenster mit älterer App-Version schreibt noch in localStorage → wird übernommen
  await p2.evaluate(() => localStorage.setItem('einsatzTagebuchV4', JSON.stringify({ profile: { displayName: 'Test Tina' }, services: [] })));
  await expect.poll(() => page.evaluate(() => state.profile.displayName)).toBe('Test Tina');
  await expect.poll(async () => (await stored(page)).profile.displayName).toBe('Test Tina');
  noErrors(errors);
});

test('Datenbank nicht erreichbar → Hinweis statt leerer App', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { saveState(); });
  await page.waitForTimeout(200);
  await page.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { value: { open() { throw new Error('gesperrt'); } } }); });
  await page.reload();
  await expect(page.locator('body')).toContainText('Datenspeicher gerade nicht erreichbar');
});
