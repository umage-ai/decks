#!/usr/bin/env node
/* ============================================================
   decks — deck → handover package
   ------------------------------------------------------------
   Produces ONE folder you can hand to a client, copy to a USB
   stick, or open on a laptop with no network:

     <deck>/package/
       index.html          the deck, with every path rewritten local
       assets/             the deck's own images
       shared/             styles.css (+ engine, project, local CSS), scripts.js
                             (+ project.js, local.js), the print marks,
                             reveal.js (shared/vendor/reveal/),
                             and only the shared assets this deck uses
       vendor/             Red Hat Display as .woff2 files, and
                             anything else the deck loads off a CDN
       <deck-name>.pdf     the hand-out
       <deck-name>.pptx    the PowerPoint fallback, IF one has been
                             built and left beside the deck
       README.txt          how to open it, for whoever receives it

   WHY THIS EXISTS. A deck in this repo loads Red Hat Display from
   Google's CDN (reveal.js itself is vendored in shared/). That is right for authoring and wrong for a
   conference: the room's wifi is somebody else's problem, and a
   deck that needs a network to render is a deck that can fail on
   stage. Everything the package needs is inside the package.

   Usage (the PDF step serves the repo itself if nothing else does):
     node tools/package-deck.js <deck-folder>
     decks package talks/quarterly-review

   Options:
     --out <dir>   write somewhere other than <deck>/package
     --no-pdf      skip the PDF
     --zip         also write <out>.zip (by default <deck>/package.zip), the
                   folder's contents at the zip's root, ready to upload
   Env:
     PORT, CHROME  as for export-pdf.js

   No npm dependencies — Node's own fetch does the downloading.
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { zipDir } = require('./lib/zip');

const PROJECT = require('./lib/project').load();
const ROOT = PROJECT.root;
/* The README's sign-off, from decks.json "presenter" ("Presented by … · email · phone"). */
const PRESENTER = typeof PROJECT.config.presenter === 'string' ? PROJECT.config.presenter : '';

/* Google's css2 endpoint serves a different font format per user agent.
   Ask as a modern browser or it hands back .ttf and the package doubles
   in size for no gain. */
const UA_MODERN =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function log(msg) { console.log(msg); }

function rmrf(p) { fs.rmSync(p, { recursive: true, force: true }); }

function copyFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

function copyDir(from, to) {
  if (!fs.existsSync(from)) return 0;
  let n = 0;
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const s = path.join(from, e.name);
    const d = path.join(to, e.name);
    if (e.isDirectory()) n += copyDir(s, d);
    else { copyFile(s, d); n++; }
  }
  return n;
}

async function download(url, opts = {}) {
  const res = await fetch(url, { headers: { 'user-agent': UA_MODERN, ...(opts.headers || {}) } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${url}`);
  return opts.text ? res.text() : Buffer.from(await res.arrayBuffer());
}

/* Pull a remote file into vendor/ and return its local filename.
   CSS IS FOLLOWED, NOT JUST COPIED, and that is the whole point of this
   function. reveal 5's black.css, when it still came off the CDN,
   opened with

       @import url(./fonts/source-sans-pro/source-sans-pro.css);

   which resolves against the CDN and quietly 404s the moment the file
   sits somewhere else — the deck still renders, in a fallback face,
   which is exactly the kind of failure nobody sees until it is on a
   projector. So every url() is fetched too, recursively, and rewritten
   to the flat name it now has. Fonts referenced by that stylesheet come
   along the same way. */
async function vendorRemote(url, outDir, seen, preferName) {
  if (seen.has(url)) return seen.get(url);

  const raw = preferName || decodeURIComponent(url.split('?')[0].split('/').pop()) || 'asset';
  const base = raw.replace(/[^A-Za-z0-9._-]/g, '-') || 'asset';
  let file = base, n = 1;
  const taken = new Set(seen.values());
  while (taken.has(file)) file = base.replace(/(\.[^.]*)?$/, m => `-${n++}${m || ''}`);
  seen.set(url, file);

  if (/\.css$/i.test(file)) {
    let css = await download(url, { text: true });
    const refs = [...new Set(
      [...css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map(m => m[1])
    )].filter(u => !/^data:/i.test(u));
    for (const ref of refs) {
      const local = await vendorRemote(new URL(ref, url).href, outDir, seen);
      css = css.split(ref).join(local);
    }
    fs.writeFileSync(path.join(outDir, file), css);
  } else {
    fs.writeFileSync(path.join(outDir, file), await download(url));
  }
  return file;
}

async function main() {
  const argv = process.argv.slice(2);
  const deck = (argv.find(a => !a.startsWith('--')) || '')
    .replace(/\\/g, '/').replace(/\/+$/, '');
  if (!deck) {
    console.error('Usage: node tools/package-deck.js <deck-folder> [--out <dir>] [--no-pdf] [--zip]');
    process.exit(1);
  }
  const deckDir = path.join(ROOT, deck);
  const src = path.join(deckDir, 'index.html');
  if (!fs.existsSync(src)) {
    console.error(`No index.html in ${deck}`);
    process.exit(1);
  }

  const outIdx = argv.indexOf('--out');
  const out = path.resolve(outIdx !== -1 ? argv[outIdx + 1] : path.join(deckDir, 'package'));
  const wantPdf = !argv.includes('--no-pdf');
  const name = path.basename(deck);
  const zipFile = out + '.zip';

  log(`Packaging ${deck}`);
  rmrf(out);
  rmrf(zipFile);   // a zip from an earlier run would no longer match the folder
  fs.mkdirSync(out, { recursive: true });

  let html = fs.readFileSync(src, 'utf8');

  /* ---- 1. the deck's own assets ------------------------------------ */
  const nAssets = copyDir(path.join(deckDir, 'assets'), path.join(out, 'assets'));
  log(`  assets/       ${nAssets} file(s)`);

  /* ---- 2. the shared layer ----------------------------------------- */
  /* Only what this deck actually reaches for. The shared folder holds
     every team photo and every client's reference logos; a package that
     shipped all of them would be handing over other people's material. */
  const sharedDir = path.join(ROOT, 'shared');
  const outShared = path.join(out, 'shared');
  // styles.css imports theme.css, engine.css, project.css and local.css; scripts.js
  // loads project.js and local.js. All of them travel with it.
  for (const f of ['styles.css', 'theme.css', 'engine.css', 'project.css', 'local.css', 'scripts.js', 'project.js', 'local.js', 'logo.svg']) {
    const p = path.join(sharedDir, f);
    if (fs.existsSync(p)) copyFile(p, path.join(outShared, f));
  }
  /* Themes: the project's default always (styles.css imports theme.css,
     which imports it), plus the brand the deck links, if any — never the
     others. A theme folder can hold a client's identity, and a package is
     handed to someone. The whole folder goes: its fonts and its marks. */
  const defTheme = /themes\/([\w-]+)\/theme\.css/.exec(fs.readFileSync(path.join(sharedDir, 'theme.css'), 'utf8'));
  const themes = new Set(defTheme ? [defTheme[1]] : []);
  for (const m of html.matchAll(/(?:\.\.\/)+shared\/themes\/([\w-]+)\/theme\.css/g)) themes.add(m[1]);
  let nTheme = 0;
  for (const t of themes) nTheme += copyDir(path.join(sharedDir, 'themes', t), path.join(outShared, 'themes', t));
  /* styles.css names these by relative url(), so they travel with it:
     IBM Plex Mono and its licence. */
  const nFonts = copyDir(path.join(sharedDir, 'fonts'), path.join(outShared, 'fonts'));
  /* reveal.js is vendored in shared/ (tools/vendor-reveal.js): the files
     the deck names, plus reveal's licence and version, and zoom.js, which
     scripts.js loads for every deck without the deck naming it. */
  const revealRefs = new Set(['LICENSE', 'VERSION', 'zoom.js']);
  for (const m of html.matchAll(/(?:\.\.\/)+shared\/vendor\/reveal\/([\w.-]+)/g)) revealRefs.add(m[1]);
  for (const f of revealRefs) {
    const p = path.join(sharedDir, 'vendor', 'reveal', f);
    if (fs.existsSync(p)) copyFile(p, path.join(outShared, 'vendor', 'reveal', f));
    else console.warn(`  ! missing vendored reveal file: ${f}`);
  }
  /* Anything under shared/assets the markup names — team photos,
     reference logos. Matches ../../shared/... and ../shared/... alike. */
  const sharedRefs = new Set();
  for (const m of html.matchAll(/(?:\.\.\/)+shared\/(assets\/[^"')\s]+)/g)) sharedRefs.add(m[1]);
  for (const rel of sharedRefs) {
    const p = path.join(sharedDir, rel);
    if (fs.existsSync(p)) copyFile(p, path.join(outShared, rel));
    else console.warn(`  ! missing shared asset: ${rel}`);
  }
  log(`  shared/       stylesheet, runtime, reveal ${fs.readFileSync(path.join(sharedDir, 'vendor', 'reveal', 'VERSION'), 'utf8').trim()}, ${nFonts} font file(s), theme(s) ${[...themes].join(' + ')} (${nTheme} file(s)) + ${sharedRefs.size} asset(s)`);

  /* ---- 3. vendor what still comes off a CDN ------------------------- */
  const outVendor = path.join(out, 'vendor');
  fs.mkdirSync(outVendor, { recursive: true });

  const seen = new Map();
  for (const url of new Set(
    [...html.matchAll(/https:\/\/cdn\.jsdelivr\.net\/npm\/[^"')\s]+/g)].map(m => m[0])
  )) {
    html = html.split(url).join(`vendor/${await vendorRemote(url, outVendor, seen)}`);
  }

  /* ---- 4. vendor the fonts ----------------------------------------- */
  /* Google's css2 endpoint returns @font-face rules pointing at
     fonts.gstatic.com; vendorRemote follows those the same way it
     follows reveal's theme imports. Named explicitly because the URL's
     last segment is "css2?family=…", which is not a filename. */
  const fontLink = html.match(/https:\/\/fonts\.googleapis\.com\/css2\?[^"']+/);
  if (fontLink) {
    const file = await vendorRemote(fontLink[0], outVendor, seen, 'fonts.css');
    html = html.split(fontLink[0]).join(`vendor/${file}`);
  }

  for (const f of fs.readdirSync(outVendor).sort()) log(`  vendor/${f}`);

  /* Google's preconnect hints are now pointing at nothing. Harmless, but
     a package that still names a CDN invites the question. */
  html = html.replace(/[ \t]*<link[^>]*rel="preconnect"[^>]*>\r?\n?/g, '');

  /* ---- 5. rewrite the shared paths --------------------------------- */
  html = html.replace(/(?:\.\.\/)+shared\//g, 'shared/');

  /* Tell the shared runtime this copy has no watch server behind it, so
     it does not open a live-reload stream that can only 404. */
  html = html.replace(/<html(\s)/i, '<html data-package$1');

  const clickable = new Set([...html.matchAll(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"/gi)].map(m => m[1]));
  const leftover = [...html.matchAll(/https?:\/\/[^"')\s]+/g)]
    .map(m => m[0])
    /* w3.org/2000/svg is a namespace identifier, never a request; an
       <a href> is for clicking, not for rendering — the outro's links are
       meant to stay remote. */
    .filter(u => !/mailto:|w3\.org/.test(u) && !clickable.has(u));
  if (leftover.length) {
    console.warn('  ! still remote (check these render offline):');
    for (const u of [...new Set(leftover)]) console.warn(`      ${u}`);
  }

  fs.writeFileSync(path.join(out, 'index.html'), html);

  /* ---- 6. the hand-out PDF ----------------------------------------- */
  if (wantPdf) {
    log('  building the PDF…');
    try {
      execFileSync(process.execPath,
        [path.join(__dirname, 'export-pdf.js'), deck, path.join(out, `${name}.pdf`)],
        { cwd: ROOT, stdio: 'inherit' });
    } catch {
      console.warn('  ! PDF step failed — see the export-pdf output above.');
      console.warn('    The runnable folder is still complete; rerun for the PDF.');
    }
  }

  /* ---- 7. a PowerPoint fallback, if one has been built -------------- */
  /* Not generated here — it is built from the PDF's pages when a venue
     cannot be trusted to run a browser. Copied in when it exists so that
     regenerating the package does not silently drop it, and so the README
     only advertises what is actually in the folder. */
  const pptx = path.join(deckDir, `${name}.pptx`);
  const hasPptx = fs.existsSync(pptx);
  if (hasPptx) {
    copyFile(pptx, path.join(out, `${name}.pptx`));
    log(`  ${name}.pptx`);
  }

  /* ---- 8. a note for whoever receives it --------------------------- */
  fs.writeFileSync(path.join(out, 'README.txt'),
`${name}
${'='.repeat(name.length)}

${hasPptx ? 'Three ways' : 'Two ways'} to use this folder. None of them needs a network.

  1. The slides.  Open index.html in any modern browser.
     Arrow keys or a clicker to advance. Press S for speaker
     notes, F for fullscreen, Escape for the slide grid,
     T to switch between the dark and the paper surface,
     ? for the full list of keys.
${hasPptx ? `
  2. PowerPoint.  ${name}.pptx, for a machine that can
     only run PowerPoint. It carries the same builds as the
     slides — the steps that appear on their own do so here
     too, and the ones that wait for you still wait — so the
     number of clicks is the same either way. Speaker notes
     are on every step.
` : ''}
  ${hasPptx ? 3 : 2}. The hand-out.  ${name}.pdf is the whole deck, one slide
     per page, with the agenda links live.

Everything the slides need is inside this folder — reveal.js,
the fonts and every image. Do not move index.html out of it.
${PRESENTER ? `\n${PRESENTER}\n` : ''}`);

  const size = (function du(p) {
    const st = fs.statSync(p);
    if (!st.isDirectory()) return st.size;
    return fs.readdirSync(p).reduce((n, f) => n + du(path.join(p, f)), 0);
  })(out);

  log(`\nDone — ${path.relative(ROOT, out)} (${(size / 1048576).toFixed(1)} MB)`);
  if (argv.includes('--zip')) {
    const z = zipDir(out, zipFile);
    log(`       ${path.relative(ROOT, zipFile)} (${z.files} files, ${(z.bytes / 1048576).toFixed(1)} MB): index.html at its root, ready to upload`);
  }
  log('Open its index.html with the network off. That is the test.');
}

main().catch(e => { console.error(e.message || e); process.exit(1); });
