// Dienst-Timeline: Einsätze auf der Zeitachse. Alle Namen sind erfunden.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

function tlState() {
  const loc = (h, m = 0) => new Date(2026, 11, 1, h, m).toISOString();
  return {
    profile: { displayName: 'Muster Max' },
    services: [{
      id: 's1', startAt: '2026-12-01T07:00', endAt: '2026-12-01T19:00', vehicle: 'RTW 1611', location: 'Musterstadt', colleagues: ['Beispiel Anna'],
      incidents: [
        { id: 'a', alarmCode: 'Sturz', lights: true, createdAt: loc(8, 12), times: { erhalten: '08:10', anfahrt: '08:12', ort: '08:25', transport: '08:50', ziel: '09:10', beendet: '09:30' } },
        { id: 'b', alarmCode: 'Atemnot', createdAt: loc(11, 0) }, // keine Zeiten → 11:00–12:00 geschätzt
        { id: 'c', alarmCode: 'Krankentransport', createdAt: loc(11, 30) }, // überschneidet sich → zweite Zeile
        { id: 'd', alarmCode: 'Nachgetragen', createdAt: new Date(2026, 11, 9, 10).toISOString() }, // passt nicht → fehlt
      ],
    }],
  };
}

test('Dienst-Timeline: Zeiten, Schätzung (Anlegen + 1 h), Überschneidung, Antippen öffnet den Einsatz', async ({ page }, info) => {
  const errors = await openApp(page, tlState());
  await page.evaluate(() => { selectedServiceId = 's1'; switchTab('dienste'); renderServiceDetail(); });
  const tl = page.locator('#service-detail-content .stl');
  await expect(tl).toBeVisible();
  const bars = tl.locator('.stl-bar');
  await expect(bars).toHaveCount(3);
  await expect(bars.filter({ hasText: 'Sturz' })).toHaveAttribute('title', 'Sturz · 08:10–09:30');
  await expect(bars.filter({ hasText: 'Sturz' }).locator('.stl-ph i')).toHaveCount(5);
  await expect(bars.filter({ hasText: 'Atemnot' })).toHaveAttribute('title', 'Atemnot · 11:00–12:00 (geschätzt)');
  await expect(bars.filter({ hasText: 'Atemnot' })).toHaveClass(/is-est/);
  const top = (t) => bars.filter({ hasText: t }).evaluate((b) => b.style.top);
  expect(await top('Atemnot')).toBe('0px');
  expect(await top('Krankentransport')).toBe('30px');
  await expect(tl.locator('.stl-miss')).toContainText('1 Einsatz');
  await expect(tl.locator('.stl-head')).toContainText('3 Einsätze');
  if (info.project.name === 'iphone') await tl.screenshot({ path: test.info().outputPath('timeline.png') });
  await expect(tl.locator('.stl-list li')).toHaveCount(3);
  await expect(tl.locator('.stl-list li').nth(1)).toContainText('11:00–12:00');
  await bars.filter({ hasText: 'Sturz' }).click();
  await expect(page.locator('#dialog-incident-view')).toBeVisible();
  noErrors(errors);
});
