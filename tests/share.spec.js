// Einsatz als Bild teilen: Bild entsteht, ohne Patientendaten/Besatzung/Zeiten/Transport.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

test('Einsatz als Bild: Vorschau und Download', async ({ page, isMobile }) => {
  const errors = await openApp(page);
  // mitgezeichnete Texte abfangen: darf nichts Vertrauliches enthalten
  await page.evaluate(() => {
    window.__drawn = [];
    const orig = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__drawn.push(String(t)); return orig.call(this, t, ...a); };
  });
  await page.evaluate(() => openIncidentView('s1', 'i1'));
  await page.click('#btn-iv-share');
  await expect(page.locator('.share-ov .share-img')).toBeVisible();
  const drawn = (await page.evaluate(() => window.__drawn)).join(' | ');
  expect(drawn).toContain('Sturz');
  expect(drawn).toContain('RTW 1');
  for (const secret of ['Notiz eins', 'Beispiel Anna', 'KH Musterstadt', 'Whg Musterstadt', '08:10']) expect(drawn).not.toContain(secret);
  const size = await page.$eval('.share-img', (i) => [i.naturalWidth, i.naturalHeight]);
  expect(size).toEqual([1080, 1350]);
  if (!isMobile) {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#share-go')]);
    expect(dl.suggestedFilename()).toMatch(/^einsatz-2026-12-01-sturz\.png$/);
  }
  noErrors(errors);
});
