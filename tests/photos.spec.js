// Fotos zum Einsatz: verschlüsselt im Fotospeicher des Workers (nachgebildet), Ansicht, Löschen,
// Titelbild aus einem Bericht und Speicheranzeige. Alle Namen sind erfunden.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** Nachgebildeter Worker: Fotos in einer Map, Aufrufe werden mitgeschrieben. */
async function fakeWorker(page) {
  const store = new Map();
  const calls = [];
  await page.route('https://sync.test/**', async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    calls.push(p);
    const json = (status, b) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
    let m = p.match(/^\/sync\/photo\/(put|get)\/([A-Za-z0-9_-]{16,64})$/);
    if (m && m[1] === 'put') { const b = req.postDataBuffer(); store.set(m[2], { b, at: Date.now() }); return json(201, { ok: true, id: m[2], size: b.length }); }
    if (m) { const x = store.get(m[2]); return x ? route.fulfill({ status: 200, contentType: 'application/octet-stream', body: x.b }) : json(404, { error: 'not_found' }); }
    if (p === '/sync/photo/usage') { let bytes = 0; store.forEach((x) => { bytes += x.b.length; }); return json(200, { count: store.size, bytes, cap: 9.5e9, free: 10e9, maxBytes: 3 << 20, today: store.size, dayMax: 200 }); }
    if (p === '/sync/photo/list') return json(200, { items: [...store].map(([id, x]) => ({ id, size: x.b.length, at: x.at })) });
    if (p === '/sync/photo/del') { const ids = JSON.parse(req.postData() || '{}').ids || []; ids.forEach((id) => store.delete(id)); return json(200, { ok: true, n: ids.length }); }
    return json(200, {});
  });
  await page.route('https://worker.test/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await page.evaluate(async () => {
    lsSet('etb_sync_url', 'https://sync.test'); lsSet('etb_sync_token', 't'.repeat(40));
    await syncKeyStore(await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']));
  });
  return { store, calls };
}

test('Foto hinzufügen: verschlüsselt hochladen, im Einsatz zeigen, löschen', async ({ page }) => {
  const errors = await openApp(page);
  const w = await fakeWorker(page);
  await page.evaluate(() => openIncidentDialog('s1', 'i1'));
  await page.locator('#inc-photo-file').setInputFiles({ name: 'szene.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('#inc-photos .ph-tile:not(.is-pending)')).toHaveCount(1);
  await expect(page.locator('#inc-photos .ph-tile img')).toHaveAttribute('src', /^blob:/);
  // Bild und Vorschau liegen verschlüsselt im Speicher (kein JPEG im Klartext)
  expect(w.store.size).toBe(2);
  for (const { b } of w.store.values()) { expect(b[0]).toBe(1); expect(b.subarray(13, 15).toString('hex')).not.toBe('ffd8'); }
  await page.evaluate(() => saveIncident());
  const photos = await page.evaluate(() => state.services[0].incidents.find((i) => i.id === 'i1').photos);
  expect(photos).toHaveLength(1);
  expect(Object.keys(photos[0]).sort()).toEqual(['at', 'h', 'id', 'size', 'w']);
  // Gerät „vergessen“ → Ansicht lädt und entschlüsselt vom Worker
  await page.evaluate(async () => { await caches.delete(PHOTO_CACHE); photoUrlMemo.clear(); openIncidentView('s1', 'i1'); });
  const tile = page.locator('#dialog-incident-view .iv-photos .ph-tile');
  await expect(tile.locator('img')).toHaveAttribute('src', /^blob:/);
  await tile.click();
  await expect(page.locator('.phv-ov .phv-slide[data-k="0"] .phv-img')).toHaveAttribute('src', /^blob:/);
  page.once('dialog', (d) => d.accept());
  await page.locator('.phv-ov #phv-del').click();
  await expect(page.locator('.phv-ov')).toHaveCount(0);
  await expect.poll(() => w.store.size).toBe(0);
  expect(await page.evaluate(() => state.services[0].incidents.find((i) => i.id === 'i1').photos)).toBeUndefined();
  noErrors(errors);
});

test('Bericht: Titelbild nur mit Haken sichern', async ({ page }) => {
  const errors = await openApp(page);
  const w = await fakeWorker(page);
  await page.evaluate(() => {
    lsSet('etb_dp_worker', 'https://worker.test'); lsSet('etb_dp_token', 'x'.repeat(32));
    window.mediaFetch = async () => ({ title: 'Unfall auf der B54', site: 'Beispielblatt', date: '01.12.2026', description: '', image: 'https://img.example.org/b54.jpg' });
    openIncidentDialog('s1', 'i2');
  });
  const dp = await page.evaluate(() => dpConfigured());
  test.skip(!dp, 'Worker-Schlüssel heißen anders');
  await page.evaluate(() => editIncLink(0, { autoLoad: true }));
  await expect(page.locator('.media-ov #md-img')).toBeVisible();
  await expect(page.locator('.media-ov #md-img-save')).not.toBeChecked();
  await page.locator('.media-ov .md-img-tog b').click();
  await expect(page.locator('.media-ov #md-img-save')).toBeChecked();
  await page.locator('.media-ov #md-save').click();
  await expect(page.locator('#inc-photos .ph-tile:not(.is-pending)')).toHaveCount(1);
  expect(w.store.size).toBe(2);
  const ref = await page.evaluate(() => incPhotos[0]);
  expect(ref.src).toBe('https://www.example.org/bericht');
  // erneut öffnen: Hinweis, dass schon ein Bild gesichert ist; Speichern ohne Haken sichert nichts
  await page.evaluate(() => editIncLink(0, { autoLoad: true }));
  await expect(page.locator('.media-ov #md-img')).toContainText('schon gesichert');
  await page.locator('.media-ov #md-save').click();
  await page.waitForTimeout(300);
  expect(w.store.size).toBe(2);
  noErrors(errors);
});

test('Einstellungen: Fotospeicher-Anzeige und Aufräumen verwaister Fotos', async ({ page }) => {
  const errors = await openApp(page);
  const w = await fakeWorker(page);
  w.store.set('verwaistesFoto000001', { b: Buffer.alloc(5000), at: Date.now() - 3 * 864e5 });
  w.store.set('frischesFoto00000001', { b: Buffer.alloc(5000), at: Date.now() });
  await page.evaluate(() => { const el = document.createElement('div'); el.id = 'phtest'; el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#fff'; el.innerHTML = '<div id="sy-photos"></div>'; document.body.appendChild(el); syncRenderPhotos(el); });
  await expect(page.locator('#phtest .ph-usage')).toContainText('von 9,5 GB');
  page.once('dialog', (d) => d.accept());
  await page.locator('#phtest #sy-photo-clean').dispatchEvent('click');
  await expect.poll(() => [...w.store.keys()]).toEqual(['frischesFoto00000001']);
  noErrors(errors);
});

test('Eine Link-Eingabe: Bildlink wird Foto, Polizei-Link Presseaussendung, sonst Bericht', async ({ page }, info) => {
  const errors = await openApp(page);
  const w = await fakeWorker(page);
  await page.evaluate(() => {
    lsSet('etb_dp_worker', 'https://worker.test'); lsSet('etb_dp_token', 'x'.repeat(32));
    window.mediaFetch = async () => ({ title: 'Einsatz der Feuerwehr', site: 'FF Musterdorf' });
    openIncidentDialog('s1', 'i3');
    setIncSection('links', true);
  });
  const inp = page.locator('#inc-link-url'), btn = page.locator('#btn-link-add');
  await expect(btn).toBeHidden();
  await inp.fill('https://img.example.org/foto2.jpg');
  await expect(btn).toHaveText('📷 Foto sichern');
  await inp.fill('https://www.polizei.gv.at/stmk/presse/aussendungen/presse0002.html?prid=1');
  await expect(btn).toHaveText('🚓 Presseaussendung');
  await inp.fill('https://ff-musterdorf.example.org/einsatz');
  await expect(btn).toHaveText('📰 Bericht hinzufügen');
  if (info.project.name === 'desktop') await page.locator('#dialog-incident .inc-sec[data-sec="links"]').screenshot({ path: test.info().outputPath('eingabe.png') });
  // Bildlink → Foto
  await inp.fill('https://img.example.org/foto2.jpg');
  await btn.click();
  await expect(page.locator('#inc-photos .ph-tile:not(.is-pending)')).toHaveCount(1);
  expect(await page.evaluate(() => ({ src: incPhotos[0].src, links: incLinks.length }))).toEqual({ src: 'https://img.example.org/foto2.jpg', links: 0 });
  expect(w.store.size).toBe(2);
  await expect(inp).toHaveValue('');
  // Seite → Bericht (Editor öffnet sich)
  await inp.fill('https://ff-musterdorf.example.org/einsatz');
  await inp.press('Enter');
  await expect(page.locator('.media-ov')).toBeVisible();
  if (info.project.name === 'desktop') { await page.waitForTimeout(600); await page.screenshot({ path: test.info().outputPath('editor.png') }); }
  await page.locator('.media-ov #md-save').click();
  expect(await page.evaluate(() => incLinks.map((l) => l.url))).toEqual(['https://ff-musterdorf.example.org/einsatz']);
  // Artikel ohne Link
  await page.locator('#btn-press-add').click();
  await expect(page.locator('.press-ov h3')).toHaveText('Artikel');
  await page.locator('.press-ov #pr-source').fill('Bezirksblatt (Print)');
  await page.locator('.press-ov #pr-title').fill('Großeinsatz im Ort');
  await page.locator('.press-ov #pr-save').click();
  expect(await page.evaluate(() => incPress.map((p) => [p.kind, p.source, p.title]))).toEqual([['article', 'Bezirksblatt (Print)', 'Großeinsatz im Ort']]);
  await expect(page.locator('#inc-media .press-card.is-press')).toContainText('Artikel · Bezirksblatt (Print)');
  noErrors(errors);
});

test('Highlights: Galerie zeigt alle Fotos, Antippen öffnet Vollbild und den Einsatz', async ({ page }, info) => {
  const errors = await openApp(page);
  await fakeWorker(page);
  await page.evaluate(async (b64) => {
    const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' });
    const a = await photoAddBlob(blob), b = await photoAddBlob(blob), c = await photoAddBlob(blob);
    const incs = state.services[0].incidents;
    incs[0].photos = [a, b]; incs[1].photos = [c];
    saveState();
    lsSet('etb_hl_view', 'gallery');
    switchTab('favoriten');
  }, PNG.toString('base64'));
  const tab = page.locator('.hl-seg [data-hl="gallery"]');
  await expect(tab).toHaveClass(/active/);
  await expect(tab).toContainText('3');
  await expect(page.locator('#favoriten-container .gal-inc')).toHaveCount(2);
  await expect(page.locator('#favoriten-container .ph-tile img[src^="blob:"]')).toHaveCount(3);
  if (info.project.name === 'iphone') await page.screenshot({ path: test.info().outputPath('galerie.png') });
  await page.locator('#favoriten-container [data-gal-i="2"]').click();
  await expect(page.locator('.phv-ov .phv-n')).toHaveText('3 / 3');
  await expect(page.locator('.phv-ov .phv-cap')).toContainText('VU PKW');
  await page.locator('.phv-ov #phv-inc').click();
  await expect(page.locator('#dialog-incident-view .iv-photos .ph-tile')).toHaveCount(1);
  noErrors(errors);
});

test('Bildbetrachter: wischen, Doppeltippen zoomt, Tippen blendet Leisten aus, nach unten wischen schließt', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate((b64) => {
    const u = 'data:image/png;base64,' + b64;
    openPhotoViewer([{ url: u }, { url: u }, { url: u }], 0, { caption: () => 'Fantasiebild' });
  }, PNG.toString('base64'));
  const ov = page.locator('.phv-ov');
  await expect(ov.locator('.phv-n')).toHaveText('1 / 3');
  await expect(ov.locator('.phv-th')).toHaveCount(3);
  const box = await ov.locator('.phv-stage').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const drag = async (dx, dy) => {
    await page.mouse.move(cx, cy); await page.mouse.down();
    for (let k = 1; k <= 6; k++) await page.mouse.move(cx + (dx * k) / 6, cy + (dy * k) / 6);
    await page.mouse.up();
  };
  await drag(-box.width * 0.4, 0); // nach links wischen → nächstes
  await expect(ov.locator('.phv-n')).toHaveText('2 / 3');
  await drag(box.width * 0.4, 0); // zurück
  await expect(ov.locator('.phv-n')).toHaveText('1 / 3');
  await ov.locator('.phv-th').nth(2).click();
  await expect(ov.locator('.phv-n')).toHaveText('3 / 3');
  // Doppeltippen zoomt, nochmal zurück
  await page.mouse.click(cx, cy); await page.mouse.click(cx, cy);
  await expect(ov).toHaveClass(/is-zoomed/);
  await page.waitForTimeout(350);
  await page.mouse.click(cx, cy); await page.mouse.click(cx, cy);
  await expect(ov).not.toHaveClass(/is-zoomed/);
  await page.waitForTimeout(350);
  // einmal tippen → Leisten aus
  await page.mouse.click(cx, cy);
  await expect(ov).toHaveClass(/is-bare/);
  // nach unten wischen schließt
  await drag(0, 260);
  await expect(ov).toHaveCount(0);
  noErrors(errors);
});

test('Bildbetrachter: zwei Finger zoomen um die Fingermitte', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate((b64) => openPhotoViewer([{ url: 'data:image/png;base64,' + b64 }], 0), PNG.toString('base64'));
  const r = await page.evaluate(() => {
    const st = document.querySelector('.phv-stage');
    const b = st.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const ev = (t, id, x, y) => st.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch', isPrimary: id === 1 }));
    ev('pointerdown', 1, cx - 40, cy); ev('pointerdown', 2, cx + 40, cy);
    ev('pointermove', 1, cx - 120, cy); ev('pointermove', 2, cx + 120, cy); // dreifacher Abstand
    const zoomed = document.querySelector('.phv-ov').classList.contains('is-zoomed');
    const tf = document.querySelector('.phv-slide[data-k="0"] .phv-img').style.transform;
    ev('pointerup', 1, cx - 120, cy); ev('pointerup', 2, cx + 120, cy);
    return { zoomed, tf };
  });
  expect(r.zoomed).toBe(true);
  expect(r.tf).toContain('scale(3)');
  noErrors(errors);
});

test('Highlights: „Geschichten“ sammelt Einsätze mit Notiz ab 500 Zeichen', async ({ page }, info) => {
  const errors = await openApp(page);
  await page.evaluate(() => {
    const incs = state.services[0].incidents;
    incs[0].note = 'Erfundene lange Notiz. '.repeat(30); // > 500 Zeichen
    incs[1].note = 'kurz';
    saveState();
    lsSet('etb_hl_view', 'story');
    switchTab('favoriten');
  });
  const tab = page.locator('.hl-seg [data-hl="story"]');
  await expect(tab).toHaveClass(/active/);
  await expect(tab).toContainText('1');
  await expect(page.locator('#favoriten-container .hl-story')).toHaveCount(1);
  await expect(page.locator('#favoriten-container .hl-story small')).toContainText('Zeichen');
  if (info.project.name === 'iphone') await page.screenshot({ path: test.info().outputPath('geschichten.png') });
  await page.locator('#favoriten-container .hl-story').click();
  await expect(page.locator('#dialog-incident-view')).toBeVisible();
  noErrors(errors);
});
