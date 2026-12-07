// Einsatz als Bild teilen: Standard ohne Vertrauliches; Inhalte per Auswahl dazu; Format wählbar.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

async function drawnTexts(page) { return (await page.evaluate(() => window.__drawn.splice(0))).join(' | '); }

test('Einsatz als Bild: Auswahl, Format und Download', async ({ page, isMobile }) => {
  const errors = await openApp(page);
  // mitgezeichnete Texte abfangen
  await page.evaluate(() => {
    window.__drawn = [];
    const orig = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__drawn.push(String(t)); return orig.call(this, t, ...a); };
  });
  await page.evaluate(() => openIncidentView('s1', 'i1'));
  await page.click('#btn-iv-share');
  await expect(page.locator('.share-ov .share-img')).toBeVisible();
  let drawn = await drawnTexts(page);
  expect(drawn).toContain('Sturz');
  expect(drawn).toContain('RTW 1');
  for (const secret of ['Notiz eins', 'Beispiel Anna', 'KH Musterstadt', 'Whg Musterstadt', '08:10']) expect(drawn).not.toContain(secret);
  expect(await page.$eval('.share-img', (c) => [c.width, c.height])).toEqual([1080, 1350]);

  // Besatzung, Zeiten und Transport dazuwählen
  for (const k of ['crew', 'times', 'route']) await page.click(`.share-ov [data-opt="${k}"]`);
  drawn = await drawnTexts(page);
  expect(drawn).toContain('Beispiel Anna');
  expect(drawn).toContain('08:10');
  expect(drawn).toContain('Whg Musterstadt');
  expect(drawn).not.toContain('Notiz eins');
  await page.click('.share-ov [data-opt="note"]');
  await expect(page.locator('.share-ov .share-warn')).toBeVisible();
  expect(await drawnTexts(page)).toContain('Notiz eins');

  // Story-Format, Auswahl bleibt gespeichert
  await page.click('.share-ov [data-fmt="story"]');
  expect(await page.$eval('.share-img', (c) => [c.width, c.height])).toEqual([1080, 1920]);
  const opts = JSON.parse(await page.evaluate(() => lsGet('etb_share_opts')));
  expect(opts).toMatchObject({ fmt: 'story', crew: true, times: true, note: true, patient: false });

  if (!isMobile) {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#share-go')]);
    expect(dl.suggestedFilename()).toMatch(/^einsatz-2026-12-01-sturz\.png$/);
  }
  noErrors(errors);
});

test('Einsatz als Bild: Fahrzeug-Icons inkl. weiterer Einsatzmittel', async ({ page }) => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAYAAAB/qH1jAAAAEklEQVR42mP8z8BQz0AEYBxVSAQAhcwD/b3pmtwAAAAASUVORK5CYII=';
  const errors = await openApp(page);
  await page.evaluate((src) => { state.vehicleCategories = [{ id: 'c1', name: 'RTW', iconNormal: src }]; state.vehicleAssignments = { 'RTW 1': 'c1' }; }, png);
  await page.evaluate(() => {
    window.__imgs = 0;
    const orig = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...a) { window.__imgs++; return orig.apply(this, a); };
  });
  await page.evaluate(() => { findIncident('s1', 'i1').inc.extraVehicles = ['RTW 1', 'FF Musterdorf']; window.__drawn = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__drawn.push(String(t)); return f.call(this, t, ...a); }; });
  await page.evaluate(() => openIncidentView('s1', 'i1'));
  await page.click('#btn-iv-share');
  // Hauptfahrzeug + weiteres Einsatzmittel mit Icon
  await expect.poll(() => page.evaluate(() => window.__imgs)).toBeGreaterThan(1);
  const drawn = (await page.evaluate(() => window.__drawn)).join(' | ');
  expect(drawn).toContain('FF Musterdorf');
  expect(drawn).toContain('🚒');
  noErrors(errors);
});
