#!/usr/bin/env node
/* ============================================================
   decks — screenshot slides of a deck, per theme
   ------------------------------------------------------------
   The design system's loudest rule is that slide overflow is a VISUAL bug: content
   past 720px is silently cut off, and `curl` and grepping do not catch it.
   Until this existed there was no way to act on that rule except to open a
   browser by hand, which meant it was followed unevenly.

   Usage (uses a server on PORT if one is up, else serves the repo itself):
     node tools/shoot.js <deck>                     # every slide, deck theme
     node tools/shoot.js <deck> --slides 1,5,19     # just these (7.2 = vertical)
     node tools/shoot.js <deck> --theme light       # force a surface
     node tools/shoot.js <deck> --theme both        # both
     node tools/shoot.js <deck> --out dir/          # default: <deck>/screenshots/
   Options via env: PORT (default 8000), CHROME.

   SLIDES ARE NUMBERED AS THE EDITOR NUMBERS THEM — 1-based, "7.2" for the
   second slide of a vertical stack — which is also how REVIEW.md and the
   speaker's copy name them. So `Slide 9` in a review note is `--slides 9`.
   (It used to take Reveal's 0-based index, and every shot taken from a note
   was the slide before.)

   Files land in <deck>/screenshots/ as 09-dark.png, 09-light.png, next to an
   index.html that shows them all — open it in the studio, or straight from
   disk. Shooting the whole deck in a theme first clears that theme's old
   shots, so a deleted slide does not leave a stale picture behind.

   A paged document (data-format="a4", "carousel", …) is shot the same way
   at ITS canvas size — 1280x1810 for A4 — in its one-page-at-a-time view.

   Each slide is captured at the deck's native 1280x720 with the viewport
   pinned, at its LAST fragment — the state the room ends up looking at, and
   the one where overflow shows. Pass --first to capture the opening state
   instead.

   SKETCHES. A slide with an OPEN sketch note in REVIEW.md (drawn with K in
   the editor) gets a second shot, 09-dark-sketch.png, with the drawing laid
   over the slide exactly where it was drawn. That picture is the brief for
   whoever acts on the note: "these two boxes, this arrow" only means
   something on top of the slide it was drawn on. Nothing to ask for — it
   happens whenever such a note exists, and stops when the note is ticked.

   screenshots/ is gitignored: these are working files for looking at, not
   artifacts. The handover artifact is the PDF (see export-pdf.js).
   ============================================================ */

const fs = require('fs');
const path = require('path');
const {
  withChrome, evaluate, waitFor, sleep, deckMetrics, READY_LIVE,
} = require('./lib/chrome');
const { projectServer } = require('./lib/static');
const { formatOf } = require('./lib/formats');
const ROOT = require('./lib/project').load().root;

function arg(name, fallback = null) {
  const i = process.argv.indexOf('--' + name);
  return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1] : fallback;
}
const flag = name => process.argv.includes('--' + name);

const label = (h, v) => String(h + 1).padStart(2, '0') + (v ? '.' + (v + 1) : '');

/* Open sketch notes from the deck's REVIEW.md, keyed "h.v" (0-based, as the
   note anchors store them), each a path relative to the deck folder. */
function openSketches(deckDir) {
  const out = new Map();
  let md;
  try { md = fs.readFileSync(path.join(deckDir, 'REVIEW.md'), 'utf8'); } catch (e) { return out; }
  let open = false;
  for (const line of md.split(/\r?\n/)) {
    const h = /^###\s+\[([ xX])\]/.exec(line);
    if (h) { open = h[1] === ' '; continue; }
    const m = /^<!--\s*note\s+(\{.*\})\s*-->\s*$/.exec(line);
    if (!m || !open) continue;
    let n;
    try { n = JSON.parse(m[1]); } catch (e) { continue; }
    if (!n.sketch || n.skipped || !/^review\/[\w-]+\.svg$/.test(n.sketch)) continue;
    const k = `${n.h | 0}.${n.v | 0}`;
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(n.sketch);
  }
  return out;
}
const PNG = /^(\d+(?:\.\d+)?)-(dark|light)\.png$/;

async function shootTheme(url, theme, want, outDir, first, sketches, fmt) {
  return withChrome(url, async client => {
    await deckMetrics(client, fmt.w, fmt.h);
    if (!await waitFor(client, READY_LIVE)) throw new Error('Deck never became ready.');

    if (theme) {
      // Write the session override the T key writes, so the runtime's own
      // resolution runs rather than us fighting it on every slide change.
      await evaluate(client, `(() => {
        try { sessionStorage.setItem('umage-theme', ${JSON.stringify(theme)}); } catch (e) {}
        document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)});
        window.dispatchEvent(new CustomEvent('umage:theme', { detail: { theme: ${JSON.stringify(theme)} } }));
      })()`);
      await sleep(400);
    }

    // Every slide, vertical stacks included, as the editor counts them.
    // Not Reveal.getSlides(): it leaves out data-visibility="uncounted",
    // so a backup slide behind the outro was never shot (the children of an
    // uncounted stack were, since only the parent carries the attribute).
    const all = JSON.parse(await evaluate(client,
      `JSON.stringify(Reveal.getHorizontalSlides().flatMap((s, h) => {
        const kids = [...s.querySelectorAll(':scope > section')];
        return kids.length ? kids.map((k, v) => [h, v]) : [[h, 0]];
      }))`));
    const named = theme || await evaluate(client, `document.documentElement.getAttribute('data-theme') || 'dark'`);
    let todo = all;
    if (want) {
      todo = [];
      for (const w of want) {
        const hit = all.find(([h, v]) => `${h + 1}${v ? '.' + (v + 1) : ''}` === w || (!w.includes('.') && h + 1 === +w && !v));
        if (hit) todo.push(hit); else console.warn(`  skipped slide ${w} — deck has ${all.filter(s => !s[1]).length}`);
      }
    } else {
      // A full run replaces this theme's set, so nothing stale survives it.
      for (const f of fs.readdirSync(outDir)) { const m = PNG.exec(f) || /^(\d+(?:\.\d+)?)-(dark|light)-sketch\.png$/.exec(f); if (m && m[2] === named) fs.unlinkSync(path.join(outDir, f)); }
    }
    const written = [];

    for (const [h, v] of todo) {
      // 99 lands on the last fragment; Reveal clamps. --first starts blank.
      await evaluate(client, `Reveal.slide(${h}, ${v}, ${first ? -1 : 99})`);
      // Auto-reveal ladders run to ~2.5s on the densest slides, and the
      // count-up figures a little past that. Anything shorter photographs
      // half-faded content and reads as a contrast bug.
      await sleep(3600);
      const { data } = await client.send('Page.captureScreenshot', { format: 'png' });
      const name = `${label(h, v)}-${named}.png`;
      fs.writeFileSync(path.join(outDir, name), Buffer.from(data, 'base64'));
      console.log(`  ${name}`);
      written.push(name);

      const sk = sketches.get(`${h}.${v}`);
      if (sk) {
        // Over .slides, which IS the 1280x720 slide box — the sketch's own
        // coordinate space — so it lands where it was drawn.
        const ok = await evaluate(client, `(async () => {
          const host = document.querySelector('.reveal .slides');
          const imgs = ${JSON.stringify(sk)}.map(src => {
            const i = document.createElement('img');
            i.className = 'umage-shoot-sketch';
            i.src = new URL(src, location.href.replace(/[?#].*$/, '')).href;
            Object.assign(i.style, { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', zIndex: 99999, pointerEvents: 'none' });
            host.appendChild(i);
            return i;
          });
          await Promise.all(imgs.map(i => i.decode().catch(() => null)));
          return imgs.every(i => i.naturalWidth > 0);
        })()`);
        if (!ok) console.warn(`  ! a sketch for slide ${label(h, v)} did not load (${sk.join(', ')})`);
        const shot = await client.send('Page.captureScreenshot', { format: 'png' });
        await evaluate(client, `document.querySelectorAll('.umage-shoot-sketch').forEach(i => i.remove())`);
        const skName = `${label(h, v)}-${named}-sketch.png`;
        fs.writeFileSync(path.join(outDir, skName), Buffer.from(shot.data, 'base64'));
        console.log(`  ${skName}  (with ${sk.length} sketch${sk.length > 1 ? 'es' : ''} from REVIEW.md)`);
        written.push(skName);
      }
    }
    return written;
  }, { width: fmt.w, height: fmt.h });
}

/* screenshots/index.html: every shot in the folder, a row per slide, both
   surfaces side by side, each linking back to its slide in the deck. */
function writeGallery(outDir, deck) {
  const rows = new Map();
  for (const f of fs.readdirSync(outDir)) {
    const m = PNG.exec(f);
    if (!m) continue;
    if (!rows.has(m[1])) rows.set(m[1], {});
    rows.get(m[1])[m[2]] = `${f}?t=${Math.round(fs.statSync(path.join(outDir, f)).mtimeMs)}`;
  }
  const keys = [...rows.keys()].sort((a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b, 'en', { numeric: true }));
  const hash = k => { const [h, v] = k.split('.'); return `#/${+h - 1}${v ? '/' + (+v - 1) : ''}`; };
  const deckHref = path.relative(outDir, path.resolve(ROOT, deck)).replace(/\\/g, '/') + '/';
  const body = keys.map(k => `<section><h2><a href="${deckHref}${hash(k)}">Slide ${+k.split('.')[0]}${k.includes('.') ? '.' + k.split('.')[1] : ''}</a></h2><div>${
    ['dark', 'light'].filter(t => rows.get(k)[t]).map(t => `<a href="${rows.get(k)[t]}" target="_blank"><img src="${rows.get(k)[t]}" loading="lazy" alt="Slide ${k}, ${t}"><span>${t === 'light' ? 'paper' : 'dark'}</span></a>`).join('')
  }</div></section>`).join('\n');
  fs.writeFileSync(path.join(outDir, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Screenshots · ${deck.split('/').pop()}</title>
<style>
:root{color-scheme:dark}body{margin:0;background:#000;color:rgba(255,255,255,.85);font:14px/1.5 system-ui,sans-serif}
main{max-width:1400px;margin:0 auto;padding:32px 16px}h1{font-weight:600;color:#fff;margin:0}p{color:rgba(255,255,255,.6);margin:4px 0 24px}
section{margin:0 0 28px}h2{font-size:14px;font-weight:600;margin:0 0 8px}h2 a{color:#d3b184;text-decoration:none}
section>div{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,520px),1fr));gap:12px}
section>div a{position:relative;display:block}img{display:block;width:100%;height:auto;border:1px solid rgba(255,255,255,.15);border-radius:4px}
span{position:absolute;top:6px;right:8px;font-size:11px;background:rgba(0,0,0,.6);color:#fff;padding:1px 6px;border-radius:3px}
</style></head><body><main><h1>${deck}</h1>
<p>${keys.length} slide(s) · taken ${new Date().toLocaleString('en-GB')} by <code>tools/shoot.js</code> · gitignored, for looking at</p>
${body}
</main></body></html>`);
}

async function main() {
  const deck = (process.argv[2] || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!deck || deck.startsWith('--')) {
    console.error('Usage: node tools/shoot.js <deck-folder> [--slides 1,7.2] [--theme light|dark|both] [--out dir] [--first]');
    process.exit(1);
  }
  const outDir = path.resolve(arg('out') || path.join(ROOT, deck, 'screenshots'));
  const slides = arg('slides') ? arg('slides').split(',').map(s => s.trim()).filter(Boolean) : null;
  const themeArg = arg('theme');
  const themes = themeArg === 'both' ? ['dark', 'light'] : [themeArg];

  const own = await projectServer(ROOT);   // this project's studio if it is up, else our own
  const url = `${own.origin}/${deck}/`;
  fs.mkdirSync(outDir, { recursive: true });

  /* A paged format (data-format) is shot one page at a time in its slides
     view, at its own canvas size: 1280x1810 for A4, 640x800 for a card. */
  const fmt = formatOf(fs.readFileSync(path.resolve(ROOT, deck, 'index.html'), 'utf8'));
  const view = u => fmt.kind === 'deck' ? u : u + '?view=slides';

  let count = 0;
  try {
    for (const theme of themes) {
      const written = await shootTheme(view(url), theme, slides, outDir, flag('first'),
        openSketches(path.resolve(ROOT, deck)), fmt);
      count += written.length;
      console.log(`${theme || 'deck theme'}: ${written.length} slide(s)`);
    }
  } finally {
    writeGallery(outDir, deck);
    if (own) await own.close();
  }
  console.log(`Wrote ${count} PNG(s) to ${outDir}`);
  console.log(`Browse them: ${path.join(outDir, 'index.html')}`);
  console.log('Look at them. Overflow is invisible in the HTML and only shows here.');
}

main().catch(err => { console.error(err.message); process.exit(1); });
