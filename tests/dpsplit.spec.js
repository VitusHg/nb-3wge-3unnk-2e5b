// Dienstplan am Desktop: Liste links, Ansicht rechts. Mobil bleibt die Kartenliste. Alle Namen sind erfunden.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

async function withPlan(page) {
  await page.evaluate(() => {
    const url = 'https://worker.example';
    lsSet(DP_WORKER_KEY, url); lsSet(DP_TOKEN_KEY, 'x'.repeat(40));
    const d = new Date(); d.setDate(d.getDate() + 1);
    const day = localDateStr(d);
    const iso = (h, add = 0) => { const x = new Date(d); x.setDate(x.getDate() + add); x.setHours(h, 0, 0, 0); return x.toISOString(); };
    const shifts = [
      { uid: 'a', start: iso(6), end: iso(18), summary: 'RTW Tagdienst', location: 'Musterstadt', colleagues: ['Muster Max', 'Beispiel Anna'] },
      { uid: 'b', start: iso(18, 2), end: iso(6, 3), summary: 'KTW Nachtdienst', location: 'Musterstadt', colleagues: ['Probe Paul'] },
    ];
    lsSet(ICS_CACHE_KEY, JSON.stringify({ url, at: Date.now(), shifts }));
    const row = (o) => ({ g: 'Rettungsdienst', u: 'RTW', nr: '', s: '06:00', e: '18:00', crew: [], open: [], self: '', loc: [], note: '', ...o });
    recordPortalPlan(cleanTdpDay({ etb: 'tdp', station: 'Musterstadt', date: day, title: 'x', at: Date.now(), rows: [
      row({ nr: '1611', crew: ['Muster Max'], open: ['EinsatzfahrerIn RTW/SEW bis 3.5 t'], self: 'Muster Max' }),
      row({ nr: '1635', crew: ['Test Tina', 'Demo Dora'] }),
    ] }));
    switchTab('dienstplan');
  });
}

test('Dienstplan: Desktop mit Liste und Ansicht, mobil Karten wie bisher', async ({ page, isMobile }) => {
  const errors = await openApp(page);
  await withPlan(page);
  const cards = page.locator('#dienstplan-container .dp-shift-card');
  await expect(cards).toHaveCount(2);
  const detail = page.locator('#dp-detail');
  if (isMobile) {
    await expect(detail).toBeHidden();
    await expect(cards.first().locator('.btn-dp-import')).toBeVisible();
  } else {
    // nächster Dienst ist vorausgewählt, rechts mit Besatzung und Tagesdienstplan
    await expect(cards.first()).toHaveClass(/is-sel/);
    await expect(cards.first().locator('.btn-dp-import')).toHaveCount(0);
    await expect(cards.first().locator('.dp-flag.is-crit')).toHaveText('⚠ Fahrer:in fehlt');
    await expect(detail.locator('h2')).toHaveText('RTW Tagdienst');
    await expect(detail.locator('.is-crew')).toContainText('Beispiel Anna');
    await expect(detail.locator('.pi-row')).toHaveCount(2);
    await expect(detail.locator('.btn-dp-import')).toBeVisible();
    // Liste und Ansicht nebeneinander
    const l = await page.locator('#dienstplan-container').boundingBox(), r = await detail.boundingBox();
    expect(r.x).toBeGreaterThan(l.x + l.width - 1);
    await cards.nth(1).click();
    await expect(detail.locator('h2')).toHaveText('KTW Nachtdienst');
    await expect(detail).toContainText('noch kein Tagesdienstplan');
    await page.keyboard.press('ArrowUp');
    await expect(detail.locator('h2')).toHaveText('RTW Tagdienst');
    await page.waitForTimeout(300);
    await page.screenshot({ path: test.info().outputPath('dp-split.png') });
  }
  noErrors(errors);
});
