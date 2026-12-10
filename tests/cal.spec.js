// Kalender-Abo: Einsatztext ohne überflüssige Beschriftungen, mit Polizeibericht und Medienlinks.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

test('Kalender-Abo: kompakter Einsatztext, Polizeibericht ausgeschrieben, Medienberichte als Links', async ({ page }) => {
  const errors = await openApp(page);
  const desc = await page.evaluate(() => {
    // bestehende Auswahl von früher (ohne die neuen Felder) → Polizeibericht/Medien kommen einmalig dazu
    lsSet('etb_cal_feed', JSON.stringify({ id: 'c1', key: 'k1', inc: ['ea', 'kz', 'veh', 'route', 'note'] }));
    const inc = state.services[0].incidents.find((i) => i.id === 'i2');
    Object.assign(inc, { lights: true, einsatzart: '3', statKz: '16', extraVehicles: ['Polizei'], note: 'Sturz im Bus' });
    inc.press[0].text = 'Erfundener Pressetext.\n\nZweiter Absatz.';
    inc.links.push({ url: 'https://www.example.org/zwei', name: 'Beispielblatt', title: 'Schwerer Unfall' });
    inc.press.push({ id: 'p2', kind: 'article', source: 'Beispielblatt', title: 'Unfall im Ort', text: '' });
    const ics = buildFeedIcs().replace(/\r\n[ \t]/g, '');
    const line = ics.split(/\r\n/).find((l) => l.startsWith('DESCRIPTION:') && l.includes('VU PKW'));
    return line.slice(12).replace(/\\n/g, '\n').replace(/\\,/g, ',').replace(/\;/g, ';');
  });
  const block = desc.slice(desc.indexOf('VU PKW'));
  expect(block).not.toMatch(/Einsatzart:|Statistik-KZ:|Start → Ziel:|Weitere Einsatzmittel/);
  expect(block).toContain('Weitere EM: Polizei');
  expect(block).toContain('B54 → KH Musterstadt');
  expect(block).toMatch(/\n3 – /);
  expect(block).toContain('Polizeibericht (Verkehrsunfall mit zwei Verletzten, 01.12.2026 18:00): Erfundener Pressetext. Zweiter Absatz.\n');
  expect(block).not.toContain('polizei.gv.at');
  expect(block).toContain('Artikel (Beispielblatt): Unfall im Ort');
  expect(block).toContain('\nUnfall auf der B54:\nhttps://www.example.org/bericht');
  expect(block).toContain('\nBeispielblatt - Schwerer Unfall:\nhttps://www.example.org/zwei');
  noErrors(errors);
});
