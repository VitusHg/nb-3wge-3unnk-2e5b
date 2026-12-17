// Großes Fantasie-Tagebuch für Leistungs-Messungen (alle Namen erfunden)
function bigState() {
  const names = ['Muster Max', 'Beispiel Anna', 'Probe Paul', 'Test Tina', 'Demo Dora', 'Fiktiv Fritz'];
  const kws = ['Sturz', 'VU PKW', 'Atemnot', 'Krankentransport', 'Brustschmerz', 'Bewusstlos', 'Fieber', 'Synkope'];
  const places = ['KH Musterstadt', 'KH Beispielort', 'Whg Musterstadt', 'Pflegeheim Probe', 'B54', 'Bahnhof'];
  const services = [];
  let n = 0;
  for (let d = 0; d < 400; d++) {
    const a = new Date(2026, 11, 10); a.setDate(a.getDate() - d * 2); a.setHours(d % 2 ? 7 : 19, 0, 0, 0);
    const e = new Date(+a + 12 * 36e5);
    const p2 = (x) => String(x).padStart(2, '0');
    const loc = (x) => `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}T${p2(x.getHours())}:${p2(x.getMinutes())}`;
    const incidents = [];
    for (let k = 0; k < 5; k++) {
      incidents.push({ id: 'i' + (n++), alarmCode: kws[(d + k) % kws.length], naca: (d + k) % 8, einsatzart: String(1 + ((d + k) % 4)), statKz: String(1 + (k % 3)),
        lights: (d + k) % 3 === 0, from: places[(d + k) % places.length], to: places[(d + k + 1) % places.length],
        times: { erhalten: `${p2((a.getHours() + k) % 24)}:10`, ort: `${p2((a.getHours() + k) % 24)}:25` }, note: 'Notiz ' + n, pzc: { diag: '', age: 20 + ((d * 7 + k) % 70) } });
    }
    services.push({ id: 's' + d, startAt: loc(a), endAt: loc(e), vehicle: 'RTW ' + (1600 + (d % 40)), location: d % 3 ? 'Musterstadt' : 'Beispielort',
      colleagues: [names[d % 6], names[(d + 2) % 6]], incidents });
  }
  return { profile: { displayName: 'Muster Max' }, places, services };
}
module.exports = { bigState };
