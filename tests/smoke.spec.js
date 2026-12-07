// Grundprüfung: App startet, alle Bereiche öffnen ohne Fehler, Versionsnummern passen zusammen.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { openApp, noErrors } = require('./helpers');

test('APP_VERSION in app.js und Cache-Version in sw.js stimmen überein', () => {
  const app = fs.readFileSync(path.join(__dirname, '../docs/app.js'), 'utf8');
  const sw = fs.readFileSync(path.join(__dirname, '../docs/sw.js'), 'utf8');
  const a = /const APP_VERSION = (\d+);/.exec(app);
  const s = /CACHE_PREFIX \+ 'v(\d+)'/.exec(sw);
  expect(a && s, 'Versionsangaben gefunden').toBeTruthy();
  expect(Number(s[1])).toBe(Number(a[1]));
});

test('alle Tabs öffnen ohne Fehler', async ({ page }) => {
  const errors = await openApp(page);
  for (const tab of ['home', 'dienste', 'dienstplan', 'statistik', 'einstellungen', 'favoriten']) {
    await page.evaluate((t) => switchTab(t), tab);
    await page.waitForTimeout(350);
    await expect(page.locator(`#tab-${tab}`)).toBeVisible();
  }
  noErrors(errors);
});

test('Tagebuch zeigt Dienste und Einsätze', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => switchTab('dienste'));
  await expect(page.locator('#service-list')).toContainText('RTW 1');
  await page.evaluate(() => openIncidentView('s1', 'i2'));
  await expect(page.locator('#dialog-incident-view')).toContainText('VU PKW');
  await expect(page.locator('#dialog-incident-view')).toContainText('Verkehrsunfall mit zwei Verletzten');
  noErrors(errors);
});
