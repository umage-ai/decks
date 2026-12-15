#!/usr/bin/env node
/* ============================================================
   rebuild shared/docs/slides/ (the agent-facing slide docs, vendored with the runtime)
   ------------------------------------------------------------
   WRITTEN FOR AN AI AGENT, NOT FOR A PERSON. An agent picking a
   layout cannot skim 46 files; it needs one table to route from
   an intent to a partial, then one file per partial with the
   constraints stated as facts. That is what this generates.

   THE PARTIAL IS THE SOURCE OF TRUTH. Everything a doc says
   about HOW a layout works is lifted verbatim from the comment
   at the top of shared/slides/<name>.html, and the example is
   the partial's own markup. Nothing is retyped, so nothing can
   drift — which is the whole reason this is generated rather
   than written. Fix a doc by fixing the partial's comment.

   WHAT LIVES HERE AND NOWHERE ELSE is the ROUTING table below:
   when to reach for a layout, when not to, and what to use
   instead. That is cross-partial knowledge — it is about the
   choice between files — so it cannot sit inside any one of
   them.

   Usage:
     node tools/build-slide-docs.js
     node tools/build-slide-docs.js --check   # CI/pre-commit: fail if stale

   ADDING A PARTIAL: add it to ROUTING below and re-run. This
   refuses to run if any partial is missing, so a new layout
   cannot land undocumented.
   ============================================================ */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SLIDES = path.join(ROOT, 'shared', 'slides');
const OUT_DIR = path.join(ROOT, 'shared', 'docs', 'slides');

/* Minimum comment a partial must carry before it may be documented. Six
   thin partials sat at one line each for months and the docs generated from
   them said nothing; this is the floor that stops that recurring. */
const MIN_COMMENT_LINES = 8;

/* The hand-written pages. Everything else in docs/slides/ is generated and is
   deleted when it stops matching a partial, so a page written by a person has
   to be named here or it is removed as an orphan — which is exactly what
   happened to ANIMATION.md the first time. They are required to exist: they
   hold the knowledge that is not about any one partial, which is the
   knowledge that goes missing. */
const HAND_WRITTEN = ['LESSONS.md', 'ANIMATION.md', 'INSPIRATION.md', 'TECHNIQUES.md'];

/* ------------------------------------------------------------------ routing

   Per partial:
     use      — the intent that should route here. Write it as the thing an
                agent is trying to say, not as a description of the layout.
     avoid    — when this is the wrong answer. The most useful field here:
                most bad slides are a good layout used for the wrong job.
     instead  — [partial, why] pairs for those cases.
     tags     — for the tag index. Lowercase, reused across partials.
     hard     — hard limits, as short imperative facts. These are the lines
                an agent should treat as constraints, not advice.
*/
const ROUTING = {
  /* ---- the frame ---- */
  'cover': {
    use: 'The deck opens: what the talk is and who is giving it.',
    avoid: 'Mid-deck. A chapter start is a section-divider.',
    instead: [['section-divider', 'to open a chapter rather than the talk']],
    tags: ['frame', 'opener'],
    hard: ['h1 two lines max, broken by hand', 'names and dates are real or absent — never invented'],
  },
  'outro': {
    use: 'The deck closes: a last line, and where to find you.',
    avoid: 'As the ask. It gives an address, not a decision.',
    instead: [['catchphrase', 'when the last word is a statement, not contact details']],
    tags: ['frame', 'closing'],
    hard: ['the last <section> by convention; + Slide keeps it last', 'real contact details or example.com — never invented ones'],
  },

  /* ---- examples ---- */
  'catchphrase': {
    use: 'Turn a corner: one statement, large, with the room looking up.',
    avoid: 'To carry an argument. Two paragraphs of .sub overflow the fold.',
    instead: [['two-column', 'when the point needs supporting detail beside it']],
    tags: ['statement', 'transition'],
    hard: ['h1 two lines max, break manually with <br>', '.sub under ~12 words'],
  },
  'section-divider': {
    use: 'Start a chapter, and give an agenda somewhere to land.',
    avoid: 'Between every slide. A divider per three slides is noise.',
    instead: [['catchphrase', 'when the chapter has a thesis rather than a title']],
    tags: ['transition', 'navigation'],
    hard: ['the id must match an agenda link exactly', '.accent-rule is optional'],
  },
  'two-column': {
    use: 'A point on the left, its evidence or picture on the right.',
    avoid: 'For two competing options — it reads as one argument, not a choice.',
    instead: [['offerings', 'for three peers side by side']],
    tags: ['argument', 'layout'],
    hard: ['headlines auto-scale in narrow columns; check the render'],
  },
  'offerings': {
    use: 'Three peers side by side: three services, three reasons, three options.',
    avoid: 'When one leads to the next — that is a process, not a menu.',
    instead: [['stat-row', 'when each card would only hold a number']],
    tags: ['argument', 'cards'],
    hard: ['three cards, one row', 'three lines of body per card at most'],
  },
  'stat-row': {
    use: 'An outcome, stated: three or four numbers and nothing else.',
    avoid: 'For a table of figures. Eight numbers are a dashboard nobody reads.',
    instead: [['offerings', 'when each figure needs a paragraph']],
    tags: ['evidence', 'numbers'],
    hard: ['three or four figures', 'every figure has a .stat-sub saying what it is measured against'],
  },
  'quote': {
    use: 'Borrowed authority: one sentence, someone else’s, at full size.',
    avoid: 'With a famous technologist nobody in the room reports to.',
    instead: [['catchphrase', 'when the sentence is ours']],
    tags: ['evidence', 'credibility'],
    hard: ['ONE sentence', 'always attribute precisely', 'never invent a quote'],
  },

  /* ---- other formats ---- */
  'page-article': {
    use: 'A handout page: a heading, a standfirst and running text in columns.',
    avoid: 'In a 16:9 deck — it is an A4 page (data-format="a4").',
    instead: [['two-column', 'in a 16:9 deck']],
    tags: ['paper', 'format'],
    hard: ['paper formats only', 'text is cut at the bottom margin, never continued'],
  },
  'card-point': {
    use: 'A social card carrying one point: a number, a statement, two lines of why.',
    avoid: 'In a 16:9 deck — it is a 640px card (data-format="carousel").',
    instead: [['stat-row', 'in a 16:9 deck']],
    tags: ['social', 'format'],
    hard: ['social formats only', 'body under ~30 words'],
  },
};

/* What a partial's canvas is, for the fold line in its doc. Paged partials
   are named by prefix; everything else is a 16:9 slide. */
const canvasOf = name => name.startsWith('page-')
  ? 'Every A4 page is 1280x1810 (landscape 1280x905) and overflow is silent: a page that is too full is cut at its bottom margin, never continued'
  : name.startsWith('card-')
    ? 'Every carousel card is 640x800 (square 640x640, story 540x960) and overflow is silent'
    : 'Every slide is 1280x720 and overflow is silent';

/* ------------------------------------------------------------------ helpers */

const read = f => fs.readFileSync(path.join(SLIDES, f + '.html'), 'utf8').replace(/\r\n/g, '\n');

/* Split a partial into its leading comment (the canonical guidance) and its
   markup (the canonical example). */
function parts(name) {
  const src = read(name);
  const m = src.match(/^\s*<!--([\s\S]*?)-->\s*/);
  if (!m) return { comment: '', markup: src.trim() };
  return { comment: m[1].replace(/\s+$/, ''), markup: src.slice(m[0].length).trim() };
}

/* The comment's body is indented to sit under `<!--`, but its FIRST line sits
   on the `<!--` line itself with no indent at all. Including that line when
   computing the common indent gives a cut of 0, nothing is stripped, and every
   following line keeps a 4-space indent — which Markdown renders as a code
   block. So: measure the indent from line two onwards, and treat line one
   separately. */
function dedent(text) {
  const lines = text.split('\n');
  const rest = lines.slice(1).filter(l => l.trim());
  const cut = rest.length ? Math.min(...rest.map(l => l.match(/^ */)[0].length)) : 0;
  return [lines[0].trim(), ...lines.slice(1).map(l => l.slice(cut))].join('\n').trim();
}

function classesOf(markup) {
  const out = new Set();
  for (const m of markup.matchAll(/class="([^"]+)"/g)) {
    m[1].split(/\s+/).forEach(c => c && out.add(c));
  }
  return [...out].sort();
}

/* The group each partial sits in, taken from the library builder so the two
   never disagree about where a slide belongs. */
function groups() {
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'build-slide-library.js'), 'utf8');
  const block = src.slice(src.indexOf('const GROUPS = ['), src.indexOf('\n];', src.indexOf('const GROUPS = [')));
  const out = {};
  let current = null;
  for (const line of block.split('\n')) {
    const g = line.match(/^\s*\['([^']+)',\s*\[\s*$/);
    if (g) { current = g[1]; continue; }
    const e = line.match(/^\s*\['([^']+)',\s*'([^']*)'\],?\s*$/);
    if (e && current) out[e[1]] = { group: current, label: e[2] };
  }
  out['cover'] = { group: 'The frame', label: 'Cover' };
  out['outro'] = { group: 'The frame', label: 'Closing / contact' };
  return out;
}

/* Table cells are Markdown, so a literal `<section>` or `<col>` in a hard
   limit would be parsed as HTML and vanish from the rendered row. Escape the
   brackets as well as the pipe. */
const md = s => s.replace(/\|/g, '\\|').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ------------------------------------------------------------------ generate */

const onDisk = fs.readdirSync(SLIDES).filter(f => f.endsWith('.html')).map(f => f.replace(/\.html$/, '')).sort();
const missing = onDisk.filter(n => !ROUTING[n]);
const ghosts = Object.keys(ROUTING).filter(n => !onDisk.includes(n));

if (ghosts.length) {
  console.error('ROUTING names a partial that does not exist: ' + ghosts.join(', '));
  process.exit(1);
}
if (missing.length) {
  console.error('Not in ROUTING, so it would have no doc: ' + missing.join(', '));
  console.error('Add an entry to tools/build-slide-docs.js — use/avoid/instead/tags/hard.');
  process.exit(1);
}

/* Every `instead` target must be a real partial. The first pass of this file
   pointed one at "brand-strip via profile", which is a description and not a
   file — it generated a link to `brand-strip via profile.md` and nothing
   complained. A dead link in the one document an agent navigates by is worse
   than a missing one. */
const deadRefs = [];
for (const [name, r] of Object.entries(ROUTING)) {
  for (const [other] of (r.instead || [])) {
    if (!ROUTING[other]) deadRefs.push(`${name} -> ${other}`);
  }
}
if (deadRefs.length) {
  console.error('ROUTING cross-reference names something that is not a partial:');
  for (const d of deadRefs) console.error('  ' + d);
  process.exit(1);
}

const thin = onDisk.filter(n => dedent(parts(n).comment).split('\n').length < MIN_COMMENT_LINES);
if (thin.length) {
  console.error('Comment too thin to document (< ' + MIN_COMMENT_LINES + ' lines): ' + thin.join(', '));
  console.error('The partial comment is the source of truth — write it there, not in the doc.');
  process.exit(1);
}

const GROUPS = groups();
const files = {};

/* ---- one doc per partial ---- */
for (const name of onDisk) {
  const r = ROUTING[name];
  const p = parts(name);
  const g = GROUPS[name] || { group: 'Ungrouped', label: name };
  const cls = classesOf(p.markup);

  let out = '';
  out += `# ${name}\n\n`;
  out += `*${g.label} — ${g.group}.* `;
  out += `Paste from \`shared/slides/${name}.html\`.\n\n`;
  out += `> GENERATED — do not edit. The guidance below is the comment at the top of\n`;
  out += `> \`shared/slides/${name}.html\`, and the example is that file's markup. To change\n`;
  out += `> anything here, edit the partial and run \`node tools/build-slide-docs.js\`.\n`;
  out += `> Routing (use / avoid / instead) lives in \`tools/build-slide-docs.js\`.\n\n`;

  out += `## Use when\n\n${r.use}\n\n`;
  out += `## Do not use when\n\n${r.avoid}\n\n`;
  if (r.instead && r.instead.length) {
    out += `## Use instead\n\n`;
    for (const [other, why] of r.instead) out += `- [\`${other}\`](${other}.md) — ${why}\n`;
    out += '\n';
  }
  out += `## Hard limits\n\n`;
  for (const h of r.hard) out += `- ${h}\n`;
  out += `\n${canvasOf(name)}. See [LESSONS.md](LESSONS.md#the-fold).\n\n`;

  /* FENCED, DELIBERATELY. The comments name markup — `<h2>`, `<br>`,
     `<section>` — which Markdown would swallow as HTML, and their "THE
     PIECES" blocks are column-aligned. A fence preserves both exactly, which
     matters more to the agent reading this than typography does. */
  out += `## Guidance\n\n`;
  out += '```text\n' + dedent(p.comment) + '\n```\n\n';

  out += `## Example\n\n\`\`\`html\n${p.markup}\n\`\`\`\n\n`;

  out += `## Classes used\n\n`;
  out += cls.map(c => '`.' + c + '`').join(' ') + '\n\n';

  out += `## Tags\n\n` + r.tags.map(t => '`' + t + '`').join(' ') + '\n';

  files[name + '.md'] = out;
}

/* ---- the entry doc ---- */
{
  /* IN THE LIBRARY'S OWN ORDER, not alphabetically. GROUPS in the library
     builder is declared in the order you would build a deck, and that
     ordering is the only editorial content in that file — worth carrying
     over rather than sorting. The frame first: cover and closing. */
  const seq = ['cover', 'outro']
    .concat(Object.keys(GROUPS).filter(n => n !== 'cover' && n !== 'outro'))
    .filter(n => onDisk.includes(n));
  const byGroup = {};
  for (const name of seq) {
    const g = (GROUPS[name] || { group: 'Ungrouped' }).group;
    (byGroup[g] ||= []).push(name);
  }
  for (const name of onDisk) {
    if (!seq.includes(name)) (byGroup['Ungrouped'] ||= []).push(name);
  }
  const order = seq.map(n => (GROUPS[n] || { group: 'Ungrouped' }).group)
    .concat(byGroup['Ungrouped'] ? ['Ungrouped'] : [])
    .filter((g, i, a) => a.indexOf(g) === i && byGroup[g]);

  const tags = {};
  for (const name of seq) for (const t of ROUTING[name].tags) (tags[t] ||= []).push(name);

  let out = '';
  out += `# Slide examples — how slides are built here\n\n`;
  out += `> GENERATED by \`node tools/build-slide-docs.js\`. Do not edit.\n\n`;
  out += `**You are an agent about to add a slide to a deck. These few partials are\n`;
  out += `examples, not a catalogue: read them — the doc and the comment at the top\n`;
  out += `of the partial — to learn how a slide is put together here, then build the\n`;
  out += `slide the talk needs. [INSPIRATION.md](INSPIRATION.md) describes many more\n`;
  out += `kinds of slide worth building.**\n\n`;

  out += `## The five rules that override everything else\n\n`;
  out += `1. **Use an example when it fits; build new when it does not.** A new\n`;
  out += `   layout is markup in the deck plus its CSS in \`shared/project.css\` (the\n`;
  out += `   project's own stylesheet, never touched by \`decks update\`); one worth\n`;
  out += `   reusing becomes a partial in the project's partials folder\n`;
  out += `   (\`decks.json\` "partials"). Behaviour it needs goes in\n`;
  out += `   \`shared/project.js\`. Never edit \`shared/styles.css\` or \`engine.css\`.\n`;
  out += `2. **Every slide is 1280x720 and overflow is SILENT** — no scrollbar, no\n`;
  out += `   error. The "Hard limits" section of each doc is the budget. Verify with\n`;
  out += `   \`node tools/check.js --visual\`, never by eye alone. A paged document\n`;
  out += `   (\`data-format="a4"\`, \`"carousel"\`, …) has the same rule at its own size:\n`;
  out += `   \`page-*\` partials are A4 pages, \`card-*\` are 640px social cards, and neither\n`;
  out += `   belongs in a 16:9 deck. See *Formats* in shared/docs/DECKS.md.\n`;
  out += `3. **Never inline a style, a colour, or a font.** Name a token. Only bare\n`;
  out += `   \`width\`/\`height\`/\`left\`/\`top\` are allowed inline, and only when they are\n`;
  out += `   data (a bar's value, a marker's coordinates).\n`;
  out += `4. **It must work on black AND on paper.** Press <kbd>T</kbd> to flip, and\n`;
  out += `   look at both. A hardcoded \`#fff\` is invisible on one of them.\n`;
  out += `5. **Never leave a client's name, numbers or systems in \`shared/\`.** It is\n`;
  out += `   copied into every deck, package and vendored repo. Invent the example content.\n\n`;

  out += `## Route by what you are trying to say\n\n`;
  out += `| I need to... | Use | Hard limit to respect |\n|---|---|---|\n`;
  for (const g of order) {
    for (const name of byGroup[g]) {
      out += `| ${md(ROUTING[name].use)} | [\`${name}\`](${name}.md) | ${md(ROUTING[name].hard[0])} |\n`;
    }
  }
  out += '\n';

  out += `## By group\n\n`;
  for (const g of order) {
    out += `**${g}** — ` + byGroup[g].map(n => `[\`${n}\`](${n}.md)`).join(' · ') + '\n\n';
  }

  out += `## By tag\n\n`;
  for (const t of Object.keys(tags).sort()) {
    out += `\`${t}\` — ` + tags[t].map(n => `[\`${n}\`](${n}.md)`).join(' · ') + '\n\n';
  }

  out += `## Common mistakes, by the layout you reached for\n\n`;
  out += `| Reached for | But if... | Use |\n|---|---|---|\n`;
  for (const g of order) {
    for (const name of byGroup[g]) {
      for (const [other, why] of (ROUTING[name].instead || [])) {
        out += `| [\`${name}\`](${name}.md) | ${md(why)} | [\`${other}\`](${other}.md) |\n`;
      }
    }
  }
  out += '\n';

  out += `## Also read\n\n`;
  out += `- [INSPIRATION.md](INSPIRATION.md) — kinds of slide to build: what each is\n`;
  out += `  for, and what makes it work.\n`;
  out += `- [TECHNIQUES.md](TECHNIQUES.md) — what the runtime and Reveal can do: the\n`;
  out += `  mark moving between slides, links that survive into the PDF, vertical\n`;
  out += `  sub-slides, fragments, notes, formats. Each with its markup and its trap.\n`;
  out += `- [LESSONS.md](LESSONS.md) — the traps that cost us time: the fold, the\n`;
  out += `  cascade, print mode, the two themes. Read before writing CSS.\n`;
  out += `- [ANIMATION.md](ANIMATION.md) — how content is sequenced onto a
`;
  out += `  slide: the timing scale, the order, what must never animate. Read
`;
  out += `  before adding or retiming a reveal.
`;
  out += `- \`/slide-library/\` — every partial rendered as a browsable deck.\n`;
  out += `- \`shared/docs/DECKS.md\` — the design system: tokens, themes, formats, the fold, the studio, exporting.\n- The project's own \`CLAUDE.md\` / \`AGENTS.md\` — its rules, and its people and contact facts.\n\n`;
  out += `## Keeping this current\n\n`;
  out += `These docs are generated. Fix a partial's comment, or its ROUTING entry in\n`;
  out += `\`tools/build-slide-docs.js\`, then run \`node tools/build-slide-docs.js\`.\n`;
  out += `\`node tools/check.js\` fails if they are stale, if a partial has no ROUTING\n`;
  out += `entry, or if a partial's comment is under ${MIN_COMMENT_LINES} lines.\n`;

  files['README.md'] = out;
}

/* ------------------------------------------------------------------ write */

const check = process.argv.includes('--check');
fs.mkdirSync(OUT_DIR, { recursive: true });

const existing = new Set(fs.existsSync(OUT_DIR)
  ? fs.readdirSync(OUT_DIR).filter(f => f.endsWith('.md') && !HAND_WRITTEN.includes(f))
  : []);
const stale = [];
for (const [f, body] of Object.entries(files)) {
  const dest = path.join(OUT_DIR, f);
  const prev = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8').replace(/\r\n/g, '\n') : null;
  if (prev !== body) stale.push(f);
  if (!check) fs.writeFileSync(dest, body);
  existing.delete(f);
}
const orphaned = [...existing];
if (!check) for (const f of orphaned) fs.unlinkSync(path.join(OUT_DIR, f));

if (check) {
  const absent = HAND_WRITTEN.filter(f => !fs.existsSync(path.join(OUT_DIR, f)));
  if (absent.length) {
    console.error('Missing hand-written page(s): ' + absent.join(', '));
    console.error('Required — see HAND_WRITTEN in tools/build-slide-docs.js.');
    process.exit(1);
  }
  if (stale.length || orphaned.length) {
    if (stale.length) console.error('Stale: ' + stale.join(', '));
    if (orphaned.length) console.error('Orphaned (partial gone?): ' + orphaned.join(', '));
    console.error('Run: node tools/build-slide-docs.js');
    process.exit(1);
  }
  console.log(`shared/docs/slides is up to date (${onDisk.length} partials)`);
} else {
  console.log(`Wrote shared/docs/slides — ${onDisk.length} partial docs + README`
    + (orphaned.length ? `, removed ${orphaned.length} orphaned` : ''));
}
