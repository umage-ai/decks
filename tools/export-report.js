#!/usr/bin/env node
/* ============================================================
   decks — print report → PDF exporter
   ------------------------------------------------------------
   The counterpart to export-pdf.js, for a flowing document written as HTML
   (a status report, a proposal): without it, it is "Ctrl/Cmd+P → Save as
   PDF, A4, default margins", which is three settings to remember at the exact moment you are trying to
   get something out of the door — and getting any of them wrong produces a
   plausible-looking PDF with the wrong page box.

   Usage (uses a server on PORT if one is up, else serves the repo itself):
     decks report <path-to-report.html> [out.pdf]
     decks report reports/q3-status.html
   Options via env:
     PORT   — local server port (default 8000)
     CHROME — full path to chrome/msedge executable (default: probe)

   preferCSSPageSize honours the report stylesheet's own `@page` (say
   `{ size: A4; margin: 14mm 13mm }`), so the page box lives in the
   stylesheet with the rest of the identity rather than in this file or in
   someone's print dialog. Anything screen-only should hide itself in the
   stylesheet's @media print block.

   IT REFUSES TO EXPORT A REPORT WITH HOLES IN IT. An unfilled
   {{PLACEHOLDER}} reaching a client is the one failure this whole flow
   exists to prevent, and it is exactly the sort of thing that survives a
   proofread at 18:40. Pass --force if you genuinely want a draft.
   ============================================================ */

const fs = require('fs');
const path = require('path');
const {
  withChrome, evaluate, waitFor, sleep, READY_STYLES,
} = require('./lib/chrome');
const { projectServer } = require('./lib/static');

async function main() {
  const rel = (process.argv[2] || '').replace(/\\/g, '/').replace(/^\.?\//, '');
  if (!rel || rel.startsWith('--')) {
    console.error('Usage: decks report <path-to-report.html> [out.pdf] [--force]');
    process.exit(1);
  }
  const abs = path.resolve(rel);
  if (!fs.existsSync(abs)) {
    console.error(`No such file: ${rel}`);
    process.exit(1);
  }

  const html = fs.readFileSync(abs, 'utf8');
  const holes = html.match(/\{\{[^}]+\}\}/g) || [];
  const isTemplate = /-template\.html$/.test(rel);
  if (holes.length && !isTemplate && !process.argv.includes('--force')) {
    const unique = [...new Set(holes)];
    console.error(`${rel} still has ${holes.length} unfilled placeholder(s):`);
    for (const h of unique.slice(0, 12)) console.error('  ' + h);
    if (unique.length > 12) console.error(`  … and ${unique.length - 12} more`);
    console.error('\nFill them, or pass --force to export a draft anyway.');
    process.exit(1);
  }
  if (isTemplate) {
    console.warn('Note: exporting the TEMPLATE itself, placeholders and all.');
  }

  const out = path.resolve(process.argv[3] && !process.argv[3].startsWith('--')
    ? process.argv[3] : abs.replace(/\.html$/, '.pdf'));

  // The project's studio if it is up, otherwise the project root served for
  // this run: a report usually links a stylesheet outside its own folder.
  const root = require('./lib/project').load().root;
  const own = await projectServer(root);
  const url = `${own.origin}/${path.relative(root, abs).split(path.sep).join('/')}`;

  await withChrome(url, async client => {
    // THE STYLESHEET FIRST, THEN THE FONTS, and that order is the whole
    // difference between an A4 report and an A4 page of unstyled HTML.
    // document.fonts.status says 'loaded' whenever nothing is outstanding —
    // including the moment before the stylesheet has arrived to request anything —
    // so waiting on fonts alone came back true at roughly t=0 and printed
    // serif type with no layout at all. See READY_STYLES in lib/chrome.js.
    if (!await waitFor(client, READY_STYLES, { tries: 75 })) {
      throw new Error('A linked stylesheet never parsed — check its <link href>: a path that\n'
        + 'climbs out of the report\'s folder needs the project root served (decks studio does).');
    }
    // Webfonts (Google Fonts or self-hosted): printing before they apply
    // silently falls back to the system stack.
    if (!await waitFor(client, `document.fonts.status === 'loaded'`, { tries: 60 })) {
      console.warn('Webfonts did not report loaded — the PDF may use fallback type.');
    }
    await sleep(300);

    /* DO NOT Emulation.setEmulatedMedia({ media: 'print' }) HERE.
       printToPDF switches to print media itself, and emulating it first makes
       Chrome apply it twice — which produced a single blank A4 page, 767
       bytes, from a document that renders perfectly in the browser. It is a
       worse failure than the one it was meant to help diagnose, because a
       blank page at least looks broken while an unstyled one looks like a
       styling problem.

       So verify the stylesheets under SCREEN media instead: every linked one
       must have loaded and parsed. A 404 leaves a <link> with no sheet, and
       the PDF would come out as unstyled serif HTML. */
    const missing = await evaluate(client,
      `[...document.querySelectorAll('link[rel="stylesheet"]')].filter(l => !l.sheet).map(l => l.getAttribute('href'))`);
    if (missing && missing.length) {
      throw new Error(`stylesheet(s) not loaded: ${missing.join(', ')} — the PDF would come out as unstyled HTML.\n`
        + 'Check the <link href> paths.');
    }

    const { stream } = await client.send('Page.printToPDF', {
      printBackground: true,
      // Honour the stylesheet's own @page (size, margins).
      preferCSSPageSize: true,
      displayHeaderFooter: false,
      transferMode: 'ReturnAsStream',
    });
    const fd = fs.openSync(out, 'w');
    for (;;) {
      const chunk = await client.send('IO.read', { handle: stream, size: 1 << 20 });
      fs.writeSync(fd, chunk.base64Encoded
        ? Buffer.from(chunk.data, 'base64') : Buffer.from(chunk.data));
      if (chunk.eof) break;
    }
    fs.closeSync(fd);
    await client.send('IO.close', { handle: stream }).catch(() => {});

    const kb = Math.round(fs.statSync(out).size / 1024);
    console.log(`Wrote ${out} — ${kb} KB, A4`);
    console.log('Open it before you send it: page breaks are a visual bug.');
  });
  if (own) await own.close();
}

main().catch(err => { console.error(err.message); process.exit(1); });
