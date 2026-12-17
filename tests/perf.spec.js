// Leistung: großes Fantasie-Tagebuch (400 Dienste, 2000 Einsätze) – jeder Bereich muss zügig aufbauen.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');
const { bigState } = require('./bigdata');

test('Leistung: alle Bereiche bauen mit großem Tagebuch schnell auf', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop reicht');
  test.setTimeout(120_000);
  const errors = await openApp(page, bigState());
  const t = await page.evaluate(async () => {
    const out = {};
    const time = async (k, fn) => { const a = performance.now(); await fn(); out[k] = Math.round(performance.now() - a); };
    await time('start', () => renderHome());
    await time('tagebuch', () => { switchTab('dienste'); renderServiceList(); });
    await time('dienst', () => { selectedServiceId = state.services[0].id; renderServiceDetail(); });
    await time('suche', () => { const i = document.getElementById('search-input'); i.value = 'sturz'; renderServiceList(); i.value = ''; });
    await time('statistik', () => { switchTab('statistik'); renderStats(); });
    await time('kollegin', () => openColleagueProfile('Beispiel Anna'));
    await time('fahrzeug', () => openVehicleProfile('RTW 1611'));
    await time('dienststelle', () => openStationProfile('Musterstadt'));
    await time('ort', () => openPlaceProfile('KH Musterstadt'));
    await time('naca', () => openStatsIncidents('naca', '3'));
    await time('highlights', () => { switchTab('favoriten'); });
    await time('einstellungen', () => { switchTab('einstellungen'); renderSettings(); });
    await time('rueckblick', () => openStory('year', 2026));
    return out;
  });
  console.log(JSON.stringify(t));
  const slow = Object.entries(t).filter(([, ms]) => ms > 1500);
  expect(slow, JSON.stringify(t)).toEqual([]);
  noErrors(errors);
});
