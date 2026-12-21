// Oberfläche: Highlights und Einstellungen.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

const SETTINGS_PAGES = ['profil', 'darstellung', 'dienstplan', 'bedienung', 'startseite', 'orte', 'fahrzeuge', 'stichwoerter',
  'dienststellen', 'portal', 'dateien', 'benachrichtigungen', 'daten', 'speicher', 'konto', 'zugang', 'ueber'];

test('Highlights: Stern-Markierungen und Einsätze mit Medien', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => { switchTab('dienste'); });
  await page.locator('#btn-open-favorites').click();
  await expect(page.locator('#tab-favoriten h1')).toHaveText('Highlights');
  await expect(page.locator('.hl-seg button')).toHaveText([/^★( Markiert)? · 1$/, /^📰( Medien)?( & Presse)? · 1$/, /^🖼️( Galerie)? · 0$/, /^📝( Geschichten)? · 0$/]);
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

test('Briefkasten: automatische Prüfung landet im Postfach, Mitteilung öffnet den Import', async ({ page }) => {
  const errors = await openApp(page);
  await page.route('https://sync.test/**', (route) => {
    const p = new URL(route.request().url()).pathname;
    const body = p === '/sync/box/info' ? { boxId: 'box12345', count: 1 } : p === '/sync/box/list' ? { items: [{ id: 'm1', at: Date.now() }] } : {};
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  const r = await page.evaluate(async () => {
    lsSet('etb_sync_url', 'https://sync.test'); lsSet('etb_sync_token', 't'.repeat(40));
    const n = await boxFetch({ quiet: true });
    return { n, bar: !!document.querySelector('.pr-bar'), overlay: !!topVisibleOverlay(), pending: boxPending };
  });
  expect(r).toEqual({ n: 1, bar: false, overlay: false, pending: 1 });
  // im Postfach als ungelesener Eintrag
  await page.evaluate(() => openDpInbox());
  await expect(page.locator('#dp-inbox-body #ib-box')).toBeVisible();
  // Antippen der Mitteilung (#briefkasten) holt ab
  const opened = await page.evaluate(() => { let called = null; window.boxFetch = (o) => { called = o || {}; return Promise.resolve(0); }; handleLaunchTarget('#briefkasten'); return called; });
  expect(opened).toEqual({});
  noErrors(errors);
});

test('Aus dem Portal: Übersicht mit Export-Link, Einfügen und letzten Importen', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => { state.portalPlans = { a: { station: 'Musterstadt', date: '2026-12-01', at: Date.now() - 3600e3, rows: [], lastChanges: [{ t: 'x' }] } }; openPortalHub(); });
  const ov = page.locator('.ph-ov');
  await expect(ov.locator('.ph-big')).toHaveAttribute('href', /dienstplan\.st\.roteskreuz\.at\/\?etb-export/);
  await expect(ov.locator('#pi-text')).toBeVisible();
  await expect(ov.locator('.ph-plan')).toHaveCount(1);
  await expect(ov.locator('.ph-plan')).toContainText('Musterstadt');
  await ov.locator('#pi-text').fill('kein Plan');
  await ov.locator('#pi-go').click();
  await expect(page.locator('.toast, .toast-container').first()).toBeVisible();
  noErrors(errors);
});

test('Kolleg:in: Link zur Personensuche in RKTel', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => openColleagueProfile('Beispiel Anna'));
  const link = page.locator('#colleague-body .cp-rktel');
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', /^(x-safari-)?https:\/\/vitushg\.github\.io\/rktel\/\?s=Beispiel%20Anna$/);
  expect(await page.evaluate(() => rktelUrl('  Dr.  Muster   Max '))).toBe('https://vitushg.github.io/rktel/?s=Dr.%20Muster%20Max');
  noErrors(errors);
});

test('Dienststelle: Telefonbuch-Link mit Dienststellen-Filter für RKTel', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => openStationProfile('Musterstadt'));
  await expect(page.locator('#colleague-body .cp-act-rktel')).toHaveAttribute('href', /^(x-safari-)?https:\/\/vitushg\.github\.io\/rktel\/\?ds=Musterstadt$/);
  expect(await page.evaluate(() => rktelUrl('Test Thomas', 'MINA'))).toBe('https://vitushg.github.io/rktel/?s=Test%20Thomas&ds=MINA');
  noErrors(errors);
});

test('Briefkasten: Fehler beim Öffnen verwirft nichts; gemerktes Mitteilungsziel wird einmal ausgeführt', async ({ page }) => {
  const errors = await openApp(page);
  let dels = 0;
  await page.route('https://sync.test/**', (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p === '/sync/box/del') dels++;
    const body = p === '/sync/box/info' ? { boxId: 'box12345', wrapped: { ct: 'x' } } : p === '/sync/box/list' ? { items: [{ id: 'm1', at: Date.now() }] } : p === '/sync/box/get' ? { env: {} } : {};
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  const r = await page.evaluate(async () => {
    lsSet('etb_sync_url', 'https://sync.test'); lsSet('etb_sync_token', 't'.repeat(40));
    window.boxSecrets = async () => ({ boxId: 'box12345', key: null });
    window.boxOpen = async () => { throw new Error('kaputt'); };
    const n = await boxFetch();
    return { n, pending: boxPending, err: JSON.parse(lsGet('etb_box_err')).msg };
  });
  expect(r).toEqual({ n: 0, pending: 1, err: 'kaputt' });
  expect(dels).toBe(0);
  const calls = await page.evaluate(async () => {
    window.__bf = 0; window.boxFetch = async () => { window.__bf++; return 0; };
    const c = await caches.open('etb-meta');
    await c.put('./__open', new Response(JSON.stringify({ hash: '#briefkasten', at: Date.now() })));
    await swOpenCheck(); await swOpenCheck();
    return window.__bf;
  });
  expect(calls).toBe(1);
  noErrors(errors);
});

test('Briefkasten: Geister-Einträge (schon abgeholt) verschwinden aus dem Postfach', async ({ page }) => {
  const errors = await openApp(page);
  await page.route('https://sync.test/**', (route) => {
    const p = new URL(route.request().url()).pathname;
    const body = p === '/sync/box/info' ? { boxId: 'box12345', wrapped: { ct: 'x' } } : p === '/sync/box/list' ? { items: [{ id: 'old1', at: Date.now() - 10 * 60000 }] } : {};
    return route.fulfill({ status: p === '/sync/box/get' ? 404 : 200, contentType: 'application/json', body: JSON.stringify(p === '/sync/box/get' ? { error: 'not_found' } : body) });
  });
  const r = await page.evaluate(async () => {
    lsSet('etb_sync_url', 'https://sync.test'); lsSet('etb_sync_token', 't'.repeat(40));
    window.boxSecrets = async () => ({ boxId: 'box12345', key: null });
    await boxFetch({ quiet: true });
    const before = boxPending;
    await boxFetch();
    const after = boxPending;
    await boxFetch({ quiet: true });
    return { before, after, again: boxPending };
  });
  expect(r).toEqual({ before: 1, after: 0, again: 0 });
  noErrors(errors);
});

test('Anmeldung & Worker: Konto-Login und Dienstplan-Schlüssel an einer Stelle', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => switchTab('einstellungen'));
  // Übersicht: erste Gruppe „Anmeldung & Worker“
  await expect(page.locator('#settings-container [data-push="zugang"]')).toContainText('Konto: nicht angemeldet');
  await page.locator('#settings-container [data-push="zugang"]').click();
  const sub = page.locator('#settings-sub');
  await expect(sub.locator('#sy-url')).toBeVisible();
  await expect(sub.locator('#dp-worker-url')).toBeVisible();
  await expect(sub.locator('#dp-worker-token')).toBeVisible();
  // Dienstplan- und Sync-Seite haben keine eigenen Eingabefelder mehr
  for (const pg of ['dienstplan', 'konto']) {
    await page.waitForTimeout(700); // Mobil: Seitenwechsel-Animation abwarten
    await page.evaluate((p) => openSettingsPage(p), pg);
    await expect(sub.locator('#dp-worker-token, #sy-pw')).toHaveCount(0);
    await expect(sub.locator('#btn-dp-zugang, #sy-to-zugang')).toHaveCount(1);
  }
  await sub.locator('#btn-dp-zugang, #sy-to-zugang').click();
  await expect(sub.locator('#dp-worker-token')).toBeVisible();
  noErrors(errors);
});

test('NACA-Merkhilfe: alle Stufen bis 7 erreichbar, auch bei niedrigem Fenster', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1300, height: 650 });
  const errors = await openApp(page);
  await page.evaluate(() => openNacaInfo());
  const rows = page.locator('#naca-info-body .naca-info-row');
  await expect(rows).toHaveCount(8);
  await rows.last().scrollIntoViewIfNeeded();
  await expect(rows.last()).toBeInViewport();
  // Liste wird nicht gestaucht (alles im Scrollbereich, nichts abgeschnitten)
  const clipped = await page.evaluate(() => { const l = document.querySelector('.naca-info-list'); return l.scrollHeight - l.clientHeight; });
  expect(clipped).toBeLessThanOrEqual(1);
  noErrors(errors);
});

test('Statistik: NACA, Einsatzart und Statistikkennzahl antippen zeigt die Einsätze', async ({ page }, info) => {
  const data = require('./helpers').sampleState();
  const inc = data.services[0].incidents;
  Object.assign(inc[0], { naca: 3, einsatzart: '1', statKz: '2', lights: true, pzc: { diag: '', age: 80 } });
  Object.assign(inc[1], { naca: 3, einsatzart: '1' });
  Object.assign(inc[2], { naca: 5, statKz: '2' });
  const errors = await openApp(page, data);
  await page.evaluate(() => switchTab('statistik'));
  const col = page.locator('[data-sinc="naca:3"]').first();
  await col.click();
  const dlg = page.locator('#dialog-colleague');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('.si-head h3')).toContainText('NACA 3');
  await expect(dlg.locator('.cp-svc')).toHaveCount(2);
  await expect(dlg.locator('.cp-svc-t')).toHaveText([/Sturz|VU PKW/, /Sturz|VU PKW/]);
  await page.screenshot({ path: info.outputPath('stats-naca.png') });
  await dlg.locator('.dialog-close').first().click();
  await page.waitForTimeout(400);
  await page.locator('[data-sinc="einsatzart:1"]').first().click();
  await expect(dlg.locator('.cp-svc')).toHaveCount(2);
  await dlg.locator('.dialog-close').first().click();
  await page.waitForTimeout(400);
  await page.locator('[data-sinc="statKz:2"]').first().click();
  await expect(dlg.locator('.cp-svc')).toHaveCount(2);
  // Antippen öffnet den Einsatz
  await dlg.locator('.cp-svc').first().click();
  await expect(page.locator('#dialog-incident-view')).toBeVisible();
  noErrors(errors);
});

test('Worker-Stand: alter Worker → „Bitte Worker aktualisieren“, aktueller → kein Hinweis', async ({ page }) => {
  const errors = await openApp(page, undefined, { etb_dp_worker: 'https://worker.example', etb_dp_token: 'x'.repeat(40) });
  let ver = null; // erst ein alter Worker ohne Kennung
  await page.route('https://worker.example/**', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: '{}',
    headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'X-ETB-Worker', ...(ver ? { 'X-ETB-Worker': ver } : {}) },
  }));
  const probe = () => page.evaluate(async () => { await fetch('https://worker.example/meta?u=x'); return workerOutdated(); });
  expect(await probe()).toBe(true);
  await page.evaluate(() => { switchTab('einstellungen'); });
  await expect(page.locator('#settings-container [data-push="zugang"]')).toContainText('Bitte Worker aktualisieren');
  await page.evaluate(() => openSettingsPage('zugang'));
  await expect(page.locator('#settings-sub #worker-outdated')).toContainText('Bitte Worker aktualisieren');
  ver = '20991231';
  expect(await probe()).toBe(false);
  await page.waitForTimeout(700);
  await page.evaluate(() => openSettingsPage('zugang'));
  await expect(page.locator('#settings-sub #worker-version')).toContainText('31.12.2099');
  await expect(page.locator('#settings-sub #worker-outdated')).toHaveCount(0);
  noErrors(errors);
});

test('Statistik: Stichwort, PZC, Altersgruppe und Heatmap-Zelle zeigen die Einsätze; Teilen als Bild', async ({ page }) => {
  const st = require('./bigdata').bigState();
  st.services[0].incidents[0].pzc = { diag: '23', age: 34 };
  const errors = await openApp(page, st);
  await page.evaluate(() => switchTab('statistik'));
  const dlg = page.locator('#dialog-colleague');
  const check = async (sel, title) => {
    await page.locator(sel).first().click();
    await expect(dlg).toBeVisible();
    await expect(page.locator('#colleague-title')).toHaveText(title);
    await expect(dlg.locator('.cp-svc').first()).toBeVisible();
    await page.evaluate(() => closeDialog('dialog-colleague'));
    await expect(dlg).toBeHidden();
  };
  await check('#stats-container .sx-pod[data-sinc^="kw:"]', 'Stichwort');
  await check('#stats-container [data-sinc^="pzc:"]', 'PZC');
  await check('#stats-container .sx-age-col[data-sinc]', 'Altersgruppe');
  await check('#stats-container .sx-hm-c[data-sinc]', 'Wann ist was los?');
  // Jahresvergleich Monat für Monat
  await expect(page.locator('#stats-container .sx-ym-col')).toHaveCount(12);
  // Teilen: Vorschau und Inhaltsauswahl
  await page.locator('#btn-stats-share').click();
  const ov = page.locator('.stats-share-ov');
  await expect(ov.locator('canvas.share-img')).toBeVisible();
  const w0 = await ov.locator('canvas.share-img').evaluate((c) => c.height);
  await ov.locator('[data-fmt="square"]').click();
  expect(await ov.locator('canvas.share-img').evaluate((c) => c.height)).toBeLessThan(w0);
  await ov.locator('[data-opt="age"]').click();
  await expect(ov.locator('[data-opt="age"]')).toHaveAttribute('aria-pressed', 'true');
  const html = await page.evaluate(() => statsPrintHtml(statsShareData));
  expect(html).toContain('Top-Stichwörter');
  expect(html).not.toContain('Beispiel Anna');
  noErrors(errors);
});
