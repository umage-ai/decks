#!/usr/bin/env node
/* ============================================================
   decks — rebuild slide-library/index.html
   ------------------------------------------------------------
   The slide library is a deck containing every partial in
   shared/slides/, one per slide, behind a linked contents page.
   It is GENERATED, never hand-edited: that is the only way it
   stays honest as the partials change.

   Usage:
     node tools/build-slide-library.js
     node tools/build-slide-library.js --check   # CI/pre-commit: fail if stale

   ADDING A PARTIAL: create shared/slides/<name>.html, add it to
   GROUPS below under the heading it belongs to, and re-run. The
   group order is the order you would build a deck in, not
   alphabetical — that ordering is the only editorial content in
   this file, so put a new entry where someone would look for it.

   The partial's own leading comment is stripped when it is
   rendered here: that guidance is for whoever opens the file,
   not for the slide. Everything else is copied verbatim, which
   means a partial that is broken in the library is broken in a
   deck too — that is the point of having this.
   ============================================================ */

const fs = require('fs');
const path = require('path');

const PROJECT = require('./lib/project').load();
const ROOT = PROJECT.root;
const SLIDES = path.join(ROOT, 'shared', 'slides');
/* Where each partial comes from: shared/slides, then the project's own
   folders (decks.json "partials"); a project's version of a name wins. */
const SOURCES = new Map();
for (const dir of PROJECT.partials) {
  let names = [];
  try { names = fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.html')); } catch (e) { continue; }
  for (const f of names) SOURCES.set(f.replace(/\.html$/, ''), path.join(ROOT, dir, f));
}
const OUT_DIR = path.join(ROOT, 'slide-library');
const OUT = path.join(OUT_DIR, 'index.html');

const GROUPS = [
  ['Examples', [
    ['catchphrase', 'Statement'],
    ['section-divider', 'Section divider'],
    ['two-column', 'Two columns'],
    ['offerings', 'Three cards'],
    ['stat-row', 'Stat row'],
    ['quote', 'Pull quote'],
  ]],
  /* PAGED FORMATS — not slides. These groups are built into libraries of
     their own, in their own format (FORMAT_LIBRARIES below), because an A4
     page or a 640px social card cannot be shown honestly on a 16:9 slide. */
  ['Handout pages', [
    ['page-article', 'Article, in columns'],
  ]],
  ['Social cards', [
    ['card-point', 'Point card'],
  ]],
];

/* Groups that are not slides: each is built as its own library, in its own
   format, at slide-library/<dir>/. The main library links to them. */
const FORMAT_LIBRARIES = {
  'Handout pages': { dir: 'pages', format: 'a4', theme: 'light', title: 'Page library' },
  'Social cards':  { dir: 'social', format: 'carousel', theme: 'dark', title: 'Social card library' },
};

const read = n => fs.readFileSync(SOURCES.get(n) || path.join(SLIDES, n + '.html'), 'utf8').replace(/\s+$/, '');
const stripComment = h => h.replace(/^\s*<!--[\s\S]*?-->\s*/, '');
const tagId = (h, id) => h.replace(/<section\b/, `<section id="${id}"`);

/* Every .html in shared/slides must appear in GROUPS, or it is invisible. */
const listed = new Set(GROUPS.flatMap(([, e]) => e.map(([slug]) => slug)));
const onDisk = fs.readdirSync(SLIDES)
  .filter(f => f.endsWith('.html'))
  .map(f => f.replace(/\.html$/, ''))
  .filter(f => f !== 'cover' && f !== 'outro');   // the frame: first and last, not in a group
const missing = onDisk.filter(f => !listed.has(f));
/* A project's own partials that the runtime does not have get a group of
   their own, before the paged formats: the project cannot edit GROUPS.
   Except the paged ones: by the same naming as the built-ins, page-* is a
   paper page and card-* a social card, and each joins the library of its
   format. On a 16:9 slide a 1810px page or a 640px card can only overflow. */
const PAGED_PREFIX = [['page-', 'Handout pages'], ['card-', 'Social cards']];
const projectOnly = [...SOURCES.keys()].filter(n => !listed.has(n) && !onDisk.includes(n) && n !== 'cover' && n !== 'outro').sort();
const pagedGroup = n => (PAGED_PREFIX.find(([p]) => n.startsWith(p)) || [])[1];
for (const n of projectOnly.filter(pagedGroup)) GROUPS.find(([g]) => g === pagedGroup(n))[1].push([n, n]);
const projectSlides = projectOnly.filter(n => !pagedGroup(n));
if (projectSlides.length) GROUPS.splice(GROUPS.findIndex(([g]) => g === 'Handout pages'), 0, ['This project', projectSlides.map(n => [n, n])]);
const ghosts = [...listed].filter(f => !onDisk.includes(f));
if (ghosts.length) {
  console.error('GROUPS names a partial that does not exist: ' + ghosts.join(', '));
  process.exit(1);
}
if (missing.length) {
  console.error('Not in GROUPS, so it would not appear in the library: ' + missing.join(', '));
  console.error('Add it to tools/build-slide-library.js under the right heading.');
  process.exit(1);
}

let rows = '';
const deckGroups = GROUPS.filter(([g]) => !FORMAT_LIBRARIES[g]);
for (const [group, entries] of deckGroups) {
  rows += `        <p class="lib-group">${group}</p>\n        <div class="lib-row">\n`;
  for (const [slug, label] of entries) {
    rows += `          <a class="lib-chip" href="#${slug}">${label}</a>\n`;
  }
  rows += '        </div>\n';
}
/* The paged libraries are linked from the footer line, not given a group of
   their own: one more row of chips put this slide 42px past its fold. */
const otherFormats = GROUPS.filter(([g]) => FORMAT_LIBRARIES[g])
  .map(([group]) => `<a href="${FORMAT_LIBRARIES[group].dir}/">${group.toLowerCase()}</a>`).join(' &middot; ');

const parts = [read('cover')];
parts.push(`    <section id="contents" class="slide-lib-contents" data-transition="fade">
      <p class="eyebrow">shared/slides</p>
      <h2>Slide library</h2>
      <div class="lib-index">
${rows}      </div>
      <p class="lib-note">A few examples of how a slide is built here &mdash; click one to jump to it. Many more kinds of slide are described in <b>shared/docs/slides/INSPIRATION.md</b>. Also: ${otherFormats}.</p>
    </section>`);

for (const [, entries] of deckGroups) {
  for (const [slug] of entries) {
    parts.push(`    <!-- ==== ${slug}.html ==== -->\n` + tagId(stripComment(read(slug)), slug));
  }
}
parts.push(read('outro'));

const tpl = fs.readFileSync(path.join(ROOT, PROJECT.template), 'utf8');
const m = /(<!-- SLIDES:START -->)([\s\S]*?)(<!-- SLIDES:END -->)/.exec(tpl);
if (!m) { console.error('SLIDES markers not found in ' + PROJECT.template); process.exit(1); }
const fill = slides => tpl.slice(0, m.index + m[1].length) + '\n\n' + slides.join('\n\n') + '\n\n    '
  + tpl.slice(m.index + m[1].length + m[2].length);

const builds = [{
  out: OUT,
  doc: fill(parts).replace(/<title>[^<]*<\/title>/, '<title>Slide library</title>'),
  count: parts.length,
}];

/* One library per paged format: the partials as the pages of a real document
   in that format, one folder deeper, so every ../shared/ path gains a ../.
   No cover or closing slide and no contents page: a paged document needs
   neither, and these libraries are short. */
for (const [group, entries] of GROUPS.filter(([g]) => FORMAT_LIBRARIES[g])) {
  const lib = FORMAT_LIBRARIES[group];
  const pages = entries.map(([slug]) =>
    `    <!-- ==== ${slug}.html ==== -->\n` + tagId(stripComment(read(slug)), slug));
  const doc = fill(pages)
    .replace(/<html lang="en" data-theme="[a-z]+">/,
      `<html lang="en" data-theme="${lib.theme}" data-format="${lib.format}" data-folio="${lib.title}">`)
    .replace(/<title>[^<]*<\/title>/, `<title>${lib.title}</title>`)
    .replace(/(["'(])\.\.\//g, '$1../../');
  builds.push({ out: path.join(OUT_DIR, lib.dir, 'index.html'), doc, count: pages.length });
}

const rel = f => path.relative(ROOT, f).split(path.sep).join('/');

/* A partial's in-deck links (an agenda's href="#introduction") point at
   section ids that a real deck gives its dividers, and that the library has
   no reason to have. Worth saying, never a failure: the partial is right,
   and `decks check` only notes it for the generated library (checkLinks). */
const ids = new Set();
for (const b of builds) for (const m of b.doc.replace(/<!--[\s\S]*?-->/g, '').matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)) ids.add(m[1]);
const deadLinks = new Map();
for (const b of builds) {
  for (const m of b.doc.replace(/<!--[\s\S]*?-->/g, '').matchAll(/\shref\s*=\s*["']#([^"'/][^"']*)["']/gi)) {
    if (!ids.has(m[1])) deadLinks.set('#' + m[1], rel(b.out));
  }
}
const noteDeadLinks = () => deadLinks.size && console.log(`note: ${[...deadLinks.keys()].join(', ')} link to ids no slide in the library has `
  + '(a partial\'s agenda pointing at a deck\'s section dividers) — fine in the partial; in a deck, give the dividers those ids.');

if (process.argv.includes('--check')) {
  // Normalise line endings: git checks these out as CRLF on Windows while we
  // always write LF, so a raw compare reports "stale" on every clean tree.
  const norm = t => t.split('\r\n').join('\n');
  for (const b of builds) {
    const cur = fs.existsSync(b.out) ? fs.readFileSync(b.out, 'utf8') : '';
    if (norm(cur) !== norm(b.doc)) {
      console.error(rel(b.out) + ' is stale — run: node tools/build-slide-library.js');
      process.exit(1);
    }
  }
  console.log('slide-library is up to date (' + builds.map(b => b.count).join(' + ') + ' slides)');
  noteDeadLinks();
  process.exit(0);
}

for (const b of builds) {
  fs.mkdirSync(path.dirname(b.out), { recursive: true });
  fs.writeFileSync(b.out, b.doc);
  console.log(`Wrote ${rel(b.out)} — ${b.count} slides`);
}
/* A partial that shows a screenshot names assets/example.png beside the
   deck: the library's copy is the placeholder, for every library it builds. */
for (const [from, name] of [['screenshot.png', 'example.png']]) {
  const example = path.join(ROOT, 'shared', 'placeholders', from);
  if (fs.existsSync(example)) for (const b of builds) {
    const to = path.join(path.dirname(b.out), 'assets', name);
    if (!fs.existsSync(to)) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(example, to); }
  }
}
console.log(`${listed.size} partials`);
noteDeadLinks();
console.log('Re-export the PDF if you are handing it round: decks pdf slide-library');
