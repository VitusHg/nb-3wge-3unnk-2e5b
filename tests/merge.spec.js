// Zusammenführen zweier Gerätestände: Medienberichte derselben Quelle dürfen nicht verloren gehen.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

test('Sync: zwei Berichte derselben Zeitung bleiben beim Zusammenführen erhalten', async ({ page }) => {
  const errors = await openApp(page);
  const r = await page.evaluate(() => {
    const inc = (links) => ({ format: 'etb-sync-1', state: { services: [{ id: 's', incidents: [{ id: 'i', links }] }] }, ls: {} });
    const a = { url: 'https://www.example.org/a', name: 'Beispielblatt', title: 'A' };
    const b = { url: 'https://www.example.org/b', name: 'Beispielblatt', title: 'B' };
    const c = { url: 'https://www.example.org/c', name: 'Beispielblatt', title: 'C' };
    const base = inc([a]);
    // Gerät 1 fügt B hinzu und ergänzt A, Gerät 2 fügt C hinzu
    const { result, conflicts } = syncMerge(base, inc([{ ...a, note: 'n' }, b]), inc([a, c]));
    return { urls: result.state.services[0].incidents[0].links.map((l) => l.url).sort(), noteA: result.state.services[0].incidents[0].links.find((l) => l.url.endsWith('/a')).note, conflicts: conflicts.length };
  });
  expect(r).toEqual({ urls: ['https://www.example.org/a', 'https://www.example.org/b', 'https://www.example.org/c'], noteA: 'n', conflicts: 0 });
  // Einträge ohne eindeutigen Schlüssel: nach Inhalt zusammenführen statt nachfragen
  const r2 = await page.evaluate(() => {
    const st = (list) => ({ format: 'etb-sync-1', state: { x: list }, ls: {} });
    const { result, conflicts } = syncMerge(st([{ v: 1 }]), st([{ v: 1 }, { v: 2 }]), st([{ v: 3 }]));
    return { x: result.state.x, conflicts: conflicts.length };
  });
  expect(r2).toEqual({ x: [{ v: 3 }, { v: 2 }], conflicts: 0 });
  noErrors(errors);
});
