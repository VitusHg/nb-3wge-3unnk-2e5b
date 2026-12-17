// Alle Popups in einem kleinen Fenster: nichts darf zusammengequetscht oder abgeschnitten sein.
const { test, expect } = require('@playwright/test');
const { openApp, noErrors } = require('./helpers');
const { bigState } = require('./bigdata');

const OPENERS = [
  ['Dienst bearbeiten', () => openServiceDialog(state.services[0].id)],
  ['Einsatz bearbeiten', () => openIncidentDialog(state.services[0].id, state.services[0].incidents[0].id)],
  ['Einsatz-Ansicht', () => openIncidentView(state.services[0].id, state.services[0].incidents[0].id)],
  ['NACA-Merkhilfe', () => openNacaInfo()],
  ['Kolleg:in', () => openColleagueProfile('Beispiel Anna')],
  ['Fahrzeug', () => openVehicleProfile('RTW 1611')],
  ['Dienststelle', () => openStationProfile('Musterstadt')],
  ['Ort', () => openPlaceProfile('KH Musterstadt')],
  ['Statistik-Einsätze', () => openStatsIncidents('naca', '3')],
  ['Statistik-Filter', () => openStatsFilterPopup()],
  ['Heatmap-Legende', () => openHeatmapLegend()],
  ['Abzeichen', () => openBadgesDialog()],
  ['Bewertungen', () => openReviewsDialog()],
  ['Zurücksetzen', () => openResetDialog()],
  ['Export', () => openExportDialog()],
  ['Kalender-Export', () => openIcsExportDialog()],
  ['Einsatz verschieben', () => openMoveIncident(state.services[0].id, state.services[0].incidents[0].id)],
  ['Fernfahrt', () => openFernfahrt(state.services[0].id, state.services[0].incidents[0].id)],
  ['Aus dem Portal', () => openPortalHub()],
  ['Briefkasten', () => openDpInbox()],
  ['Glocke', () => openQuickBellSheet()],
  ['Aufgaben', () => openTodoAll()],
  ['Bearbeiten Person', () => openEntityEdit('person', 'Beispiel Anna')],
  ['Fahrzeug bearbeiten', () => openEntityEdit('vehicle', 'RTW 1611')],
  ['Heatmap-Tag', () => openHeatmapDay(state.services[0].startAt.slice(0, 10))],
  ['Tagesdienstplan', () => openTdpPopup()],
  ['Liste', () => showListPopup('Test', Array.from({ length: 40 }, (_, i) => ['Eintrag ' + i, 40 - i]))],
];

for (const vp of [{ width: 360, height: 520 }, { width: 900, height: 480 }]) {
  test(`Popups bei ${vp.width}×${vp.height}: alles erreichbar, nichts gequetscht`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'Fenstergröße wird hier selbst gesetzt');
    test.setTimeout(90_000);
    await page.setViewportSize(vp);
    const errors = await openApp(page, bigState());
    const problems = [];
    for (let i = 0; i < OPENERS.length; i++) {
      const name = OPENERS[i][0];
      const res = await page.evaluate(async ([src]) => {
        document.querySelectorAll('.lp-ov, .action-sheet-overlay').forEach((d) => d.remove());
        document.querySelectorAll('.dialog-overlay').forEach((d) => { if (d.style.display !== 'none') finalizeDialogClose(d); });
        try { await (0, eval)('(' + src + ')')(); } catch (e) { return { err: String(e) }; }
        await new Promise((r) => setTimeout(r, 450));
        const out = [];
        const H = innerHeight, W = innerWidth;
        const open = [...document.querySelectorAll('.dialog-overlay, .action-sheet-overlay')].filter((d) => getComputedStyle(d).display !== 'none');
        if (!open.length) return { none: true };
        for (const ov of open) {
          const box = ov.querySelector('.dialog-box, .action-sheet') || ov;
          const br = box.getBoundingClientRect();
          if (br.top < -1 || br.bottom > H + 1) out.push(`${ov.id}: Box ragt aus dem Fenster (${Math.round(br.top)}–${Math.round(br.bottom)} / ${H})`);
          if (br.left < -1 || br.right > W + 1) out.push(`${ov.id}: Box zu breit (${Math.round(br.width)} / ${W})`);
          for (const el of box.querySelectorAll('*')) {
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || !el.offsetParent) continue;
            const ovY = cs.overflowY;
            if (ovY !== 'hidden' && ovY !== 'clip') continue;
            if (cs.textOverflow === 'ellipsis' || cs.webkitLineClamp !== 'none' && cs.webkitLineClamp) continue;
            if (el.clientHeight < 4) continue;
            if (el.scrollHeight > el.clientHeight + 4) {
              out.push(`${ov.id}: <${el.tagName.toLowerCase()} class="${el.className}"> abgeschnitten (${el.clientHeight} von ${el.scrollHeight}px)`);
            }
          }
        }
        return { out };
      }, [OPENERS[i][1].toString()]);
      if (res.err) problems.push(`${name}: Fehler ${res.err}`);
      else if (res.none) problems.push(`${name}: kein Popup offen`);
      else res.out.forEach((p) => problems.push(`${name}: ${p}`));
    }
    expect(problems, problems.join('\n')).toEqual([]);
    noErrors(errors);
  });
}
