#!/usr/bin/env node
/* ============================================================
   decks — deck → PDF exporter
   ------------------------------------------------------------
   Drives an installed Chrome/Edge over the DevTools protocol and
   prints a Reveal deck in its ?print-pdf layout. Plain `chrome
   --headless --print-to-pdf` does NOT work for our decks: Reveal
   builds the print layout asynchronously (fonts → .pdf-page divs →
   'pdf-ready' event) and Chrome prints at the load event, yielding a
   single blank page. This script waits for the layout to settle.

   The shared runtime detects ?print-pdf and pins every animation to
   its final state (html.print-export rules in shared/styles.css), so
   the PDF captures finished slides. It also stamps each printed page
   with its own slide's theme, so a deck that changes surface mid-way
   prints that way.

   Usage — one command, no server to start first:
     node tools/export-pdf.js <deck-folder> [out.pdf] [--full-res] [--notes]
     decks pdf talks/quarterly-review
   If something already serves the repo on PORT it is used; otherwise the
   exporter serves the repo itself for the length of the run
   (tools/lib/static.js).

   --notes   the speaker's copy: every slide followed by a page holding its
             speaker notes (Reveal's showNotes=separate-page, styled in
             styles.css under .speaker-notes-pdf). Written next to the deck
             as <deck>-notes.pdf. Slides without notes get no notes page.

   Options via env:
     PORT   — local server port to try first (default 8000)
     CHROME — full path to chrome/msedge executable (default: probe)

   The Chrome plumbing lives in tools/lib/chrome.js, shared with
   shoot.js and check.js. No npm dependencies anywhere.
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { withChrome, evaluate, waitFor, sleep, READY_PRINT } = require('./lib/chrome');
const { projectServer } = require('./lib/static');

const ROOT = require('./lib/project').load().root;
const NOTES = process.argv.includes('--notes');

/* ---- Images: the whole of the file size, and none of the logo ----
   Measured on a 38-slide workshop deck's export (9.7 MB): images were 89% of the
   bytes, the printed wordmark a few KB. Two things made them large, and
   neither is visible on the page:

   1. Chrome embeds every <img> at its SOURCE resolution, whatever size it
      is shown at. A 2000x1500 photo used as a 97pt thumbnail went in at
      ~1,500 ppi — 2.45 MB for something the size of a stamp.
   2. It re-encodes everything that is not already a JPEG LOSSLESSLY (Flate).
      A 32 KB portrait .webp became 371 KB; a 276 KB .webp photo, megabytes.
      Only .jpg sources are passed through untouched (/DCTDecode).

   So, in the print layout and nowhere else — the deck's HTML and files are
   never touched — each distinct image is redrawn at no more than MAX_SCALE
   times the largest size it is actually shown at, and photographs are handed
   over as JPEG so Chrome passes them straight through. 3x means the PDF is
   still pixel-sharp full-screen on a 4K display (a 1280px page at 3840px).

   Screenshots, diagrams and anything with transparency STAY LOSSLESS: JPEG
   fringes text and flat colour, and "crisp" is the point. They still lose
   the pixels no screen can show, which is most of their weight.

   `--full-res` skips the whole pass, for when someone needs the originals. */
const FULL_RES = process.argv.includes('--full-res');

/* ---- Text: a static font, so Chrome can embed it once ----
   After the images, the next weight was the TEXT. Google Fonts serves Chrome
   a family as ONE variable file for every weight, and Chrome's PDF backend
   cannot embed a variable font as a font: it falls back to Type 3, drawing
   each glyph as a vector outline — and it does that per page. The export of
   a 38-slide workshop deck carried 37 Type 3 fonts for 38 pages, with every
   glyph repeated some 25 times; the slide library, 93.

   So for every family the deck loads from fonts.googleapis.com, the print
   gets the SAME typeface as static per-weight files — Fontsource's build,
   same design and metrics — declared after the deck's own @font-face rules,
   which makes them the ones that win. Chrome then embeds an ordinary subset,
   shared across pages, and the text stays real selectable text. A theme
   that self-hosts static woff2 (the default theme's IBM Plex Sans) needs nothing,
   and gets nothing. Nothing in the deck changes: this is injected into the
   print layout only, and --full-res skips it along with the image pass. */
const FONTSOURCE = 'https://cdn.jsdelivr.net/npm/@fontsource/';
const STATIC_FONTS = `(async () => {
  try {
    // "family=Red+Hat+Display:wght@300;400" -> "Red Hat Display"
    const families = [...new Set([...document.querySelectorAll('link[href*="fonts.googleapis.com/css"]')]
      .flatMap(l => [...new URL(l.href).searchParams.getAll('family')].map(f => f.split(':')[0].replace(/\\+/g, ' '))))];
    if (!families.length) return { loaded: 0, families: [] };
    const sheets = ['300', '400', '500', '600', '700', '400-italic', '500-italic', '600-italic'];
    const faces = [[300, 'normal'], [400, 'normal'], [500, 'normal'], [600, 'normal'],
      [700, 'normal'], [400, 'italic'], [500, 'italic'], [600, 'italic']];
    const text = document.body.innerText.slice(0, 20000);
    let loaded = 0;
    for (const fam of families) {
      const slug = fam.toLowerCase().replace(/\\s+/g, '-');
      // A weight the family does not have 404s; that is fine, the rest still load.
      await Promise.all(sheets.map(sh => new Promise(res => {
        const l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = '${FONTSOURCE}' + slug + '@5/' + sh + '.css';
        l.onload = res; l.onerror = res;
        document.head.appendChild(l);
      })));
      // Ask for every face explicitly: fonts load lazily, and printing before
      // they arrive would print the fallback.
      const got = await Promise.all(faces.map(([w, st]) => document.fonts.load(st + ' ' + w + ' 24px "' + fam + '"', text)));
      loaded += got.filter(g => g.length).length;
    }
    await document.fonts.ready;
    return { loaded, families };
  } catch (err) { return { error: String(err && err.message || err) }; }
})()`;
const OPTIMISE_IMAGES = `(async () => {
  try {
  const MAX_SCALE = 3;       // device px per CSS px on the printed page
  const JPEG_QUALITY = 0.92;
  const PHOTO_RATIO = 3;     // lossless this many times the JPEG = a photograph
  const imgs = [...document.querySelectorAll('.reveal img')];
  await Promise.all(imgs.map(i => i.decode().catch(() => {})));

  // One entry per source, sized for its LARGEST use, so an image that
  // appears twice is still embedded once.
  const bySrc = new Map();
  for (const img of imgs) {
    const src = img.currentSrc || img.src;
    if (!src || src.startsWith('data:image/svg') || /\\.svg(\\?|#|$)/i.test(src)) continue;
    if (!img.naturalWidth || !img.naturalHeight) continue;
    const box = img.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    // Pixels needed per source pixel. max() covers object-fit: cover, where
    // the image overflows its box on one axis.
    const need = Math.max(box.width / img.naturalWidth, box.height / img.naturalHeight);
    const e = bySrc.get(src) || { src, img, need: 0, els: [] };
    e.need = Math.max(e.need, need);
    e.els.push(img);
    bySrc.set(src, e);
  }

  let resized = 0, jpeg = 0, kept = 0;
  for (const e of bySrc.values()) {
    const { img } = e;
    const nw = img.naturalWidth, nh = img.naturalHeight;
    const scale = Math.min(1, e.need * MAX_SCALE);
    const w = Math.max(1, Math.round(nw * scale)), h = Math.max(1, Math.round(nh * scale));
    const isJpeg = /\\.jpe?g(\\?|#|$)/i.test(e.src);
    const lossySource = isJpeg || /\\.webp(\\?|#|$)/i.test(e.src);
    // Already a JPEG at a size worth keeping: Chrome passes it through
    // untouched, which beats anything we could do to it.
    if (isJpeg && scale > 0.9) { kept++; continue; }

    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);

    // Transparency rules JPEG out.
    const px = ctx.getImageData(0, 0, w, h).data;
    let alpha = false;
    for (let i = 3; i < px.length; i += 4) if (px[i] < 255) { alpha = true; break; }

    const toBlob = (type, q) => new Promise(r => c.toBlob(r, type, q));
    const png = await toBlob('image/png');
    const jpg = alpha ? null : await toBlob('image/jpeg', JPEG_QUALITY);
    // PHOTOGRAPHIC is decided by the encoders, not guessed. A screenshot or a
    // diagram is flat colour and hard edges, which PNG packs tightly and JPEG
    // fringes; a photo is the opposite. A lossy source (.jpg, .webp) has
    // already been through a JPEG-class codec, so 0.92 costs nothing visible.
    const asJpeg = !!jpg && (lossySource || png.size > jpg.size * PHOTO_RATIO);
    const blob = asJpeg ? jpg : png;
    // Lossless and not smaller: nothing gained, leave the original in place.
    if (!blob || (!asJpeg && scale > 0.9)) { kept++; continue; }
    const url = URL.createObjectURL(blob);
    await Promise.all(e.els.map(el => new Promise(res => {
      el.onload = el.onerror = res;
      el.removeAttribute('srcset');
      el.src = url;
    })));
    if (scale < 1) resized++;
    if (asJpeg) jpeg++;
  }
  return { sources: bySrc.size, resized, jpeg, kept };
  } catch (err) { return { error: String(err && err.message || err) }; }
})()`;

async function main() {
  const deck = (process.argv[2] || '').replace(/\\/g, '/').replace(/\/+$/, '');
  if (!deck) {
    console.error('Usage: node tools/export-pdf.js <deck-folder> [out.pdf]');
    process.exit(1);
  }
  const query = '?print-pdf' + (NOTES ? '&showNotes=separate-page' : '');
  const outArg = process.argv.slice(3).find(a => !a.startsWith('--'));
  const out = path.resolve(outArg || path.join(ROOT, deck, path.basename(deck) + (NOTES ? '-notes' : '') + '.pdf'));
  if (!fs.existsSync(path.join(ROOT, deck, 'index.html'))) {
    console.error(`No ${deck}/index.html under ${ROOT}`);
    process.exit(1);
  }

  // This project's studio if it is up; otherwise our own server, for this run only.
  const srv = await projectServer(ROOT);
  if (srv.own) console.log(`  serving the project on ${srv.origin} for this run`);
  const url = `${srv.origin}/${deck}/${query}`;

  try { await exportPdf(url, out); }
  finally { await srv.close(); }
}

async function exportPdf(url, out) {
  await withChrome(url, async client => {
    if (!await waitFor(client, READY_PRINT)) {
      throw new Error('Reveal print layout never became ready (30s).');
    }
    await sleep(500); // one settle beat for final paints (masks, images)

    if (!FULL_RES) {
      const f = await evaluate(client, STATIC_FONTS);
      if (f && f.error) console.warn(`  static fonts skipped: ${f.error}`);
      else if (f && f.families && f.families.length) console.log(`  fonts: ${f.loaded} static faces of ${f.families.join(', ')}`);
    }

    if (!FULL_RES) {
      const r = await evaluate(client, OPTIMISE_IMAGES);
      if (r && r.error) console.warn(`  image pass skipped: ${r.error}`);
      else if (r) console.log(`  images: ${r.resized} downscaled, ${r.jpeg} as JPEG, `
        + `${r.kept} left as they were (of ${r.sources} distinct sources)`);
      await sleep(300);
    }

    const pages = await evaluate(client,
      `document.querySelectorAll('.reveal .pdf-page').length`);
    if (NOTES) {
      const n = await evaluate(client, `document.querySelectorAll('.reveal .speaker-notes-pdf').length`);
      console.log(`  speaker notes: ${n} slide${n === 1 ? '' : 's'} with notes`
        + (n ? '' : ' — none in this deck, so this is the plain PDF'));
    }

    // A deck prints honouring Reveal's injected @page size (1280×720, no
    // margin). A PAGED format (data-format, see scripts.js) prints at its
    // real size instead: Reveal's @page is the canvas in px — 1280x1810 for
    // A4, which is 339x479mm, A4-shaped but not A4 — so the paper size is
    // given here and the canvas scaled onto it. A social card comes out at
    // the pixel width the network asks for (1080). Same pages, same vectors.
    const fmt = await evaluate(client,
      `typeof UMAGE_FORMAT === 'object' ? JSON.stringify(UMAGE_FORMAT) : 'null'`);
    const format = fmt ? JSON.parse(fmt) : null;
    const size = paperFor(format);
    if (size) {
      // printToPDF's own `scale` is ignored once Reveal's print layout has
      // set an @page — the pages came out shrunk and split. So restate the
      // page box in CSS, after Reveal's, and zoom the body onto it. The body,
      // not .slides: Reveal pins body to the canvas width and .reveal clips.
      await evaluate(client, `(() => {
        const st = document.createElement('style');
        st.textContent = '@page { size: ${size.w}in ${size.h}in; margin: 0; } '
          + 'html.paged.print-export body { zoom: ${size.scale} !important; }';
        document.head.appendChild(st);
      })()`);
      await sleep(300);
      console.log(`  format: ${format.label} — ${size.label}`);
    }
    const { stream } = await client.send('Page.printToPDF', {
      printBackground: true, preferCSSPageSize: true,
      marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
      displayHeaderFooter: false, transferMode: 'ReturnAsStream',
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
    console.log(`Wrote ${out} — ${pages} pages, ${kb} KB`);
  });
}

/* The physical page for a paged format, in the inches printToPDF takes,
   and the scale that maps the canvas onto it; null for a deck. A format
   with `mm` is paper; with `px` it is a screen size (a social card). Chrome
   caps zoom at nothing, but keep it under 2 anyway: story (540 -> 1080) is
   exactly 2. */
function paperFor(f) {
  if (!f || f.kind === 'deck') return null;
  if (f.mm) {
    const w = f.mm[0] / 25.4, h = f.mm[1] / 25.4;
    return { w, h, scale: w * 96 / f.w, label: `${f.mm[0]}x${f.mm[1]}mm` };
  }
  if (f.px) {
    return { w: f.px[0] / 96, h: f.px[1] / 96, scale: Math.min(2, f.px[0] / f.w), label: `${f.px[0]}x${f.px[1]}px` };
  }
  return null;
}

main().catch(err => { console.error(err.message); process.exit(1); });
