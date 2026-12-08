// Oberfläche: Highlights und Einstellungen.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

const SETTINGS_PAGES = ['profil', 'darstellung', 'dienstplan', 'bedienung', 'startseite', 'orte', 'fahrzeuge', 'stichwoerter',
  'dienststellen', 'portal', 'dateien', 'benachrichtigungen', 'daten', 'speicher', 'konto', 'ueber'];

test('Highlights: Stern-Markierungen und Einsätze mit Medien', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => { switchTab('dienste'); });
  await page.locator('#btn-open-favorites').click();
  await expect(page.locator('#tab-favoriten h1')).toHaveText('Highlights');
  await expect(page.locator('.hl-seg button')).toHaveText(['★ Markiert · 1', '📰 Medien & Presse · 1']);
  await expect(page.locator('#favoriten-container .inc-row-title')).toHaveText(['★Sturz']);
  await page.locator('[data-hl="media"]').click();
  await expect(page.locator('#favoriten-container .inc-row')).toHaveCount(1);
  await expect(page.locator('#favoriten-container .inc-row-media')).toContainText('Verkehrsunfall mit zwei Verletzten');
  noErrors(errors);
});

test('alle Einstellungsseiten öffnen ohne Fehler; ⓘ sitzt in der Überschrift', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop: Seiten nebeneinander, Breiten prüfbar');
  const errors = await openApp(page);
  await page.evaluate(() => switchTab('einstellungen'));
  for (const pg of SETTINGS_PAGES) {
    await page.evaluate((p) => openSettingsPage(p), pg);
    await page.waitForTimeout(250);
    const bad = await page.evaluate(() => {
      const sub = document.getElementById('settings-sub');
      const out = [];
      sub.querySelectorAll('.set-info-btn').forEach((b) => {
        const head = b.closest('.set-group-header, .popup-col-title');
        if (!head) { out.push('ⓘ ohne Überschrift'); return; }
        // rechte Kante nicht weiter als die Karten der Seite
        const card = sub.querySelector('.set-group, .settings-code-list, .settings-add-row');
        if (card && b.getBoundingClientRect().right > card.getBoundingClientRect().right + 1) out.push('ⓘ ragt über die Karten hinaus');
      });
      return out;
    });
    expect(bad, `Seite ${pg}`).toEqual([]);
  }
  noErrors(errors);
});

test('Präsentationsmodus liegt unter Darstellung, nicht in der Übersicht', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => switchTab('einstellungen'));
  await expect(page.locator('#settings-container #set-praes')).toHaveCount(0);
  await page.fill('#set-search', 'präsentation');
  await expect(page.locator('#settings-container .set-row:visible')).toHaveCount(1);
});

test('Einsatz-Ansicht: Notiz ist aufgeklappt und lässt sich einklappen', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => openIncidentView('s1', 'i1'));
  const card = page.locator('.iv-note-card');
  await expect(card).toHaveAttribute('open', '');
  await expect(card.locator('.iv-note')).toContainText('Notiz eins');
  await card.locator('summary').click();
  await expect(card).not.toHaveAttribute('open', '');
  await expect(card.locator('summary small')).toBeVisible();
  noErrors(errors);
});

test('Briefkasten: automatische Prüfung zeigt nur einen Hinweis, Mitteilung öffnet den Import', async ({ page }) => {
  const errors = await openApp(page);
  await page.route('https://sync.test/**', (route) => {
    const p = new URL(route.request().url()).pathname;
    const body = p === '/sync/box/info' ? { boxId: 'box12345' } : p === '/sync/box/list' ? { items: [{ id: 'm1', at: Date.now() }] } : {};
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  const r = await page.evaluate(async () => {
    lsSet('etb_sync_url', 'https://sync.test'); lsSet('etb_sync_token', 't'.repeat(40));
    const n = await boxFetch({ quiet: true });
    return { n, bar: !!document.querySelector('.pr-bar.is-box'), overlay: !!topVisibleOverlay() };
  });
  expect(r).toEqual({ n: 1, bar: true, overlay: false });
  // Antippen der Mitteilung (#briefkasten) holt ab
  const opened = await page.evaluate(() => { let called = null; window.boxFetch = (o) => { called = o || {}; return Promise.resolve(0); }; handleLaunchTarget('#briefkasten'); return called; });
  expect(opened).toEqual({});
  expect(await page.locator('.pr-bar.is-box').count()).toBe(0);
  noErrors(errors);
});

test('Kolleg:in: Link zur Personensuche in RKTel', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => openColleagueProfile('Beispiel Anna'));
  const link = page.locator('#colleague-body .cp-rktel');
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', 'https://vitushg.github.io/rktel/?s=Beispiel%20Anna');
  expect(await page.evaluate(() => rktelUrl('  Dr.  Muster   Max '))).toBe('https://vitushg.github.io/rktel/?s=Dr.%20Muster%20Max');
  noErrors(errors);
});

test('Dienststelle: Telefonbuch-Link mit Dienststellen-Filter für RKTel', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => openStationProfile('Musterstadt'));
  await expect(page.locator('#colleague-body .cp-act-rktel')).toHaveAttribute('href', 'https://vitushg.github.io/rktel/?ds=Musterstadt');
  expect(await page.evaluate(() => rktelUrl('Test Thomas', 'MINA'))).toBe('https://vitushg.github.io/rktel/?s=Test%20Thomas&ds=MINA');
  noErrors(errors);
});
