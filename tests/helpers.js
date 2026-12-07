// Gemeinsame Hilfen für die Tests. Alle Namen sind erfunden.
const { expect } = require('@playwright/test');

/** Beispiel-Tagebuch: zwei Dienste, Einsätze mit Zeiten, Transport, Fernfahrt, Links und Presseaussendung. */
function sampleState() {
  return {
    profile: { displayName: 'Muster Max' },
    places: ['KH Musterstadt'],
    services: [
      {
        id: 's1', startAt: '2026-12-01T07:00', endAt: '2026-12-01T19:00', vehicle: 'RTW 1', location: 'Musterstadt',
        colleagues: ['Beispiel Anna'],
        incidents: [
          { id: 'i1', alarmCode: 'Sturz', favorite: true, times: { erhalten: '08:10', ort: '08:25' }, from: 'Whg Musterstadt', to: 'KH Musterstadt', note: 'Notiz eins' },
          {
            id: 'i2', alarmCode: 'VU PKW', from: 'B54', to: 'KH Musterstadt', ff: { nr: '12', km: 140, route: 'A–B', date: '2026-12-01' },
            links: [{ url: 'https://www.example.org/bericht', name: 'Unfall auf der B54' }],
            press: [{ id: 'p1', url: 'https://www.polizei.gv.at/stmk/presse/aussendungen/presse0001.html?prid=1234abcd&pro=0', title: 'Verkehrsunfall mit zwei Verletzten', date: '01.12.2026 18:00', text: 'Erfundener Pressetext.' }],
          },
          { id: 'i3', alarmCode: 'Atemnot' },
        ],
      },
      { id: 's2', startAt: '2026-11-20T19:00', endAt: '2026-11-21T07:00', vehicle: 'KTW 2', colleagues: ['Probe Paul'], incidents: [{ id: 'i4', alarmCode: 'Krankentransport' }] },
    ],
  };
}

/**
 * Seite mit Daten im alten Speicher (localStorage) öffnen – die App übernimmt sie beim Start
 * in die Datenbank. Nur beim allerersten Laden der Seite (danach liegen sie in der Datenbank).
 */
async function openApp(page, data = sampleState(), extraLs = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(({ data, extraLs }) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    if (data) localStorage.setItem('einsatzTagebuchV4', JSON.stringify(data));
    Object.entries(extraLs).forEach(([k, v]) => localStorage.setItem(k, v));
  }, { data, extraLs });
  await page.goto('./');
  await ready(page);
  return errors;
}

/** Warten, bis die App gestartet ist. */
async function ready(page) {
  await page.waitForFunction(() => typeof state !== 'undefined' && typeof switchTab === 'function' && document.querySelector('#tab-home'));
  await page.waitForTimeout(300);
}

/** Gespeicherten Stand lesen (so wie er in der Datenbank liegt). */
async function stored(page) {
  return page.evaluate(() => JSON.parse(lsGet('einsatzTagebuchV4') || 'null'));
}

function noErrors(errors) { expect(errors, errors.join('\n')).toEqual([]); }

module.exports = { sampleState, openApp, ready, stored, noErrors };
