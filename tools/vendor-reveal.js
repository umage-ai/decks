#!/usr/bin/env node
/* ============================================================
   decks — reveal.js, vendored into shared/vendor/reveal/
   ------------------------------------------------------------
   Every deck loads reveal.js from ../shared/vendor/reveal/, the
   same way it loads styles.css — never from a CDN. This script is
   the only way those files change:

     node tools/vendor-reveal.js 6.0.2

   It downloads the five files a deck uses from that release, trims
   them (below), and writes them under FLAT names, so a version bump
   is one command and one diff in shared/ and touches no deck:

     reveal.js    the UMD build — defines the global Reveal
     reveal.css   reveal's structural CSS
     black.css    reveal's black theme, minus its fonts
     notes.js     the speaker-view plugin (RevealNotes)
     zoom.js      Alt+click to zoom into part of a slide (RevealZoom) —
                  loaded by scripts.js, not by the deck's markup
     LICENSE      reveal's MIT licence
     VERSION      the release these came from

   Then: node tools/check.js --visual, node tools/test-editor.js,
   a PDF export, and re-derive REVEAL_THEME in check.js from the new
   black.css (check.js prints a note when it sees a version it was
   not transcribed from).

   TRIMMING. black.css carries reveal's own face, Source Sans Pro —
   in 5.x as an @import of a font stylesheet, in 6.x as four woff
   files inlined as base64 (575 KB of the file's 585 KB). No deck
   uses it: styles.css sets every face through --font-sans and
   --font-mono, and the themes override reveal's --r-*-font. So the
   @import and every @font-face block are dropped. sourceMappingURL
   comments are dropped too: the .map files are not vendored, and a
   dangling one is a 404 in every devtools session.

   Why not npm: decks are opened from disk and copied into other
   repos with shared/, and neither has a node_modules to resolve
   from. No npm dependencies — Node's own fetch does the downloading.
   ============================================================ */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'shared', 'vendor', 'reveal');

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version || '')) {
  console.error('Usage: node tools/vendor-reveal.js <version>   e.g. 6.0.2');
  process.exit(1);
}
const major = +version.split('.')[0];
const CDN = `https://cdn.jsdelivr.net/npm/reveal.js@${version}/`;

/* Where each file sits in the release. 6.0 moved the plugins under dist/. */
const FILES = {
  'reveal.js': 'dist/reveal.js',
  'reveal.css': 'dist/reveal.css',
  'black.css': 'dist/theme/black.css',
  'notes.js': major >= 6 ? 'dist/plugin/notes.js' : 'plugin/notes/notes.js',
  'zoom.js': major >= 6 ? 'dist/plugin/zoom.js' : 'plugin/zoom/zoom.js',
  'LICENSE': 'LICENSE',
};

function stripMaps(s) {
  return s.replace(/\n?\/[/*][#@] sourceMappingURL=[^\n]*?(\*\/)?(?=\n|$)/g, '');
}

/* Drop @import of fonts and every @font-face block, by brace counting —
   the inlined base64 makes a regex over the block's body impractical. */
function stripFonts(css) {
  css = css.replace(/@import\s+url\([^)]*fonts[^)]*\)\s*;?\s*\n?/g, '');
  let out = '', i = 0;
  for (;;) {
    const at = css.indexOf('@font-face', i);
    if (at < 0) { out += css.slice(i); break; }
    out += css.slice(i, at);
    let j = css.indexOf('{', at), depth = 0;
    for (; j < css.length; j++) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}' && --depth === 0) break;
    }
    i = j + 1;
    while (css[i] === '\n' || css[i] === '\r') i++;
  }
  if (/@font-face|base64/.test(out)) throw new Error('black.css still carries fonts after trimming');
  return out;
}

async function get(rel) {
  const res = await fetch(CDN + rel);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${CDN + rel}`);
  return res.text();
}

(async () => {
  const files = {};
  for (const [name, rel] of Object.entries(FILES)) files[name] = await get(rel);

  files['reveal.js'] = stripMaps(files['reveal.js']);
  files['notes.js'] = stripMaps(files['notes.js']);
  files['zoom.js'] = stripMaps(files['zoom.js']);
  files['reveal.css'] = stripMaps(files['reveal.css']);
  files['black.css'] = stripFonts(stripMaps(files['black.css']));
  if (!/\bReveal\b/.test(files['reveal.js'])) throw new Error('reveal.js does not look like the UMD build');
  if (!/RevealNotes/.test(files['notes.js'])) throw new Error('notes.js does not define RevealNotes');
  if (!/RevealZoom/.test(files['zoom.js'])) throw new Error('zoom.js does not define RevealZoom');

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(OUT, name), text);
  fs.writeFileSync(path.join(OUT, 'VERSION'), version + '\n');

  for (const name of [...Object.keys(files), 'VERSION']) {
    const kb = (fs.statSync(path.join(OUT, name)).size / 1024).toFixed(1);
    console.log(`  shared/vendor/reveal/${name.padEnd(11)} ${kb.padStart(6)} KB`);
  }
  console.log(`reveal.js ${version} vendored.`);
})().catch(e => { console.error(e.message); process.exit(1); });
