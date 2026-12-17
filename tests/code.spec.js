// Code-Checks ohne Browser: doppelte Namen auf oberster Ebene überschreiben sich still
// (so lief die Speicheranzeige jahrelang über die falsche fmtBytes-Fassung).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

for (const file of ['app.js', 'sw.js']) {
  test(`${file}: keine doppelten Funktions- oder Variablennamen auf oberster Ebene`, async () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'docs', file), 'utf8');
    const names = [...src.matchAll(/^(?:async\s+)?function\s*\*?\s*([A-Za-z0-9_$]+)|^(?:const|let|var|class)\s+([A-Za-z0-9_$]+)/gm)].map((m) => m[1] || m[2]);
    const seen = new Set(), dup = new Set();
    names.forEach((n) => (seen.has(n) ? dup.add(n) : seen.add(n)));
    expect([...dup]).toEqual([]);
  });
}
