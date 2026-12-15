#!/usr/bin/env node
/* ============================================================
   decks — one command for everything that fails silently
   ------------------------------------------------------------
   This repo's failure modes are almost all quiet. A slide that overruns 720px
   is cut off with no scrollbar and no error. An agenda link written `#/id` navigates fine
   live and dies in the PDF. A paper colour that drifts from the report system
   looks fine on its own and wrong beside a report. None of it breaks a build,
   because there is no build.

   So: `node tools/check.js`, and it says what is wrong.

     node tools/check.js              # static checks, no browser, fast
     node tools/check.js --visual     # also drive Chrome for the overflow
                                      #   sweep on BOTH themes (needs a
                                      #   server; set PORT, default 8000)
     node tools/check.js --deck <d>   # limit the visual sweep to one deck
     node tools/check.js --visual --deck slide-library --brand better
                                      # every partial, in another theme

   EVERY CHECK HERE EXISTS BECAUSE SOMETHING SLIPPED THROUGH. The colour audit
   is the clearest case: the light theme landed with the whole file swept for
   literal white, black and brand, and the schedule timer still kept a
   near-black scrim on paper with dark grey type on it — because it named
   `rgba(17,17,17,.78)`, which is none of those three. Add a check when you
   find a bug, not a comment saying to be careful.
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const PROJECT = require('./lib/project').load();
const ROOT = PROJECT.root;
const PRIVATE = Array.isArray(PROJECT.config.private) ? PROJECT.config.private.filter(w => typeof w === 'string' && w) : [];
/* Newlines are normalised on the way in. Every check here is a regex over
   source text and several anchor on a newline — on a Windows clone with
   core.autocrlf=true the working tree is CRLF, so the QR quiet-zone entry in
   COLOUR_EXCEPTIONS (which ends "#fff;" + newline) stopped matching and the
   colour audit failed at HEAD on a clean checkout. A pre-commit hook that
   refuses every commit is worse than no hook: it teaches --no-verify. */
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const exists = p => fs.existsSync(path.join(ROOT, p));

const problems = [];
const notes = [];
const fail = (check, msg) => problems.push({ check, msg });
const note = (check, msg) => notes.push({ check, msg });

/* ---------------------------------------------------------------- helpers */

/* Deck folders are any directory holding an index.html, excluding the
   template's own home and the report templates. */
function deckFolders() {
  const out = [];
  (function walk(rel) {
    for (const e of fs.readdirSync(path.join(ROOT, rel || '.'), { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (r === 'shared' || r === 'tools'
            || r === 'print-templates' || r === 'docs') continue;
        /* tools/package-deck.js writes <deck>/package/, which holds a rewritten
           copy of the deck plus a vendored reveal.js. It is gitignored build
           output and it goes stale the moment the deck is edited, so checking
           it reports the last build's bugs as if they were the deck's. Not a deck. */
        if (e.name === 'package') continue;
        /* tools/shoot.js writes <deck>/screenshots/index.html, a gallery. Not a deck either. */
        if (e.name === 'screenshots') continue;
        walk(r);
      } else if (e.name === 'index.html' && rel) {
        out.push(rel);
      }
    }
  })('');
  return [...new Set(out)].sort();
}

/* ------------------------------------------------- 1. slide library fresh */

function checkLibrary() {
  try {
    execFileSync(process.execPath,
      [path.join(__dirname, 'build-slide-library.js'), '--check'],
      { cwd: ROOT, stdio: 'pipe' });
  } catch (e) {
    fail('slide-library', 'stale or unbuildable — run: decks library\n    '
      + String(e.stderr || e.stdout || e.message).trim().split('\n').join('\n    '));
  }
}

/* ------------------------------------------- 1b. agent slide docs fresh */

/* shared/docs/slides/ is generated from the partials, so it cannot drift from them —
   but only if something checks. Same shape as the library check above: shell
   out to the builder's own --check, which also refuses when a partial has no
   ROUTING entry, when a cross-reference names something that is not a
   partial, or when a partial's comment is too thin to document. */
function checkSlideDocs() {
  try {
    execFileSync(process.execPath,
      [path.join(__dirname, 'build-slide-docs.js'), '--check'],
      { cwd: ROOT, stdio: 'pipe' });
  } catch (e) {
    const out = ((e.stdout || '') + (e.stderr || '')).toString().trim();
    fail('slide-docs', 'stale or unbuildable — run: node tools/build-slide-docs.js\n    '
      + out.split('\n').join('\n    '));
  }
}

/* --------------------------------------------- 3. tokens in a CSS block */

function tokensIn(css, blockStart) {
  const i = css.indexOf(blockStart);
  if (i < 0) return null;
  // Comments out first: prose that says "as --mark: the treatment…" would
  // otherwise read as a declaration and swallow the real one after it.
  const body = css.slice(i, css.indexOf('\n}', i)).replace(/\/\*[\s\S]*?\*\//g, '');
  const out = {};
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    out[m[1]] = m[2].replace(/\/\*[\s\S]*?\*\//g, '').trim().toLowerCase();
  }
  return out;
}

/* ---------------- 4. no literal colours in engine.css (styles.css's rules) */

/* Everything below the token block must name a token, so a deck can be
   flipped end to end. The exceptions are real and documented at :root; each
   is listed here with the reason, so an unexplained new one is a failure
   rather than a judgement call. */
const COLOUR_EXCEPTIONS = [
  [/stroke: #fff;/g, 'the handwritten wordmark mask — white means visible'],
  [/mask-image: linear-gradient\([^;]*;/g, 'mask gradients — #000 means opaque'],
  /* \r?\n, not \n: styles.css is CRLF, so the bare \n never matched and this
     exception silently did nothing — leaving the colour check red on main,
     which is the state that teaches everyone to pass --no-verify. */
  [/background: #fff;\r?\n/g, 'QR quiet zone and the depicted phone shutter'],
  [/color: #0a0a0a;/g, 'tag type on a status fill inside a dark-pinned phone'],
  [/rgb\(0 0 0 \/ 0\.(86|55)\)/g, 'the lightbox scrim, always dark by design'],
  [/rgb\(255 255 255 \/ 0\.86\)/g, 'lightbox caption, on that always-dark scrim'],
  [/background: #15366b;|color: #cdd8ef;|color: #111;/g, 'a depicted EU number plate — a plate does not turn into paper'],
];

function checkColours() {
  const css = read('shared/engine.css');
  const head = css.indexOf('/* ===== Slide-library index');
  if (head < 0) { fail('colours', 'could not find the end of the token block.'); return; }
  let body = css.slice(head);
  // Comments are prose and may legitimately mention a hex.
  body = body.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [re] of COLOUR_EXCEPTIONS) body = body.replace(re, '');

  // rgb(var(--ob) / .62) is a token expression, not a literal — and a naive
  // rgba?\([^)]*\) stops at the first ")" inside it, so the token itself got
  // reported as a violation. Match a colour function only when its whole
  // argument list is numbers, and never when it contains var() or color-mix().
  const literals = [...new Set(
    [...body.matchAll(/rgba?\(\s*[\d.,%\s/]+\)|#[0-9a-fA-F]{3,8}\b/g)].map(m => m[0])
  )];
  if (literals.length) {
    fail('colours',
      `${literals.length} literal colour(s) below the token block — these cannot\n`
      + '    follow the theme, and a rule that names one renders wrong on the other\n'
      + '    surface:\n      ' + literals.join('\n      ')
      + '\n    Use a token, or a ladder rung (--f02..--f50, --b08..--b55), or\n'
      + '    color-mix() off an existing token. If it genuinely must not theme,\n'
      + '    add it to COLOUR_EXCEPTIONS in tools/check.js WITH the reason.');
  }
}

/* ------------------------------------------ 5. partials stay deck-agnostic */

function checkPartials() {
  const dir = path.join(ROOT, 'shared', 'slides');
  for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(dir, f), 'utf8');
    const markup = html.replace(/<!--[\s\S]*?-->/g, '');

    /* The house rule is that styling lives in styles.css, never in the
       markup. But not every inline style is styling: a <col style="width:24%">
       is the shape of one particular table, and a time bar's
       style="height:75%" IS the number the slide exists to show — move either
       into a class and you have to invent a class per instance.

       So the line is: a bare `width` or `height` is DATA and allowed — a
       percentage on a time bar's segment, a rem on a table's row-number
       column. So are `left`/`top`/`right`/`bottom`: an .ocr-box's four
       percentages are where a thing sits in one specific photograph, which
       is data about that image and cannot become a class without inventing
       one per marker. Anything else (a colour, a font, a MAX-width, a
       margin) is styling and belongs in a class.

       A CUSTOM PROPERTY SET TO A NUMBER OR A LENGTH is data too, and by the
       same argument: `--foundation-cols: 6` is how many columns THIS instance
       has, and the alternative is a class per column count, which is the
       invention the rule above exists to prevent. Values that look like a
       colour are still rejected — a custom property is otherwise a hole
       straight through the colour audit. */
    for (const m of markup.matchAll(/\sstyle="([^"]*)"/g)) {
      const decls = m[1].split(';').map(d => d.trim()).filter(Boolean);
      const styling = decls.filter(d =>
        !/^(width|height|left|top|right|bottom)\s*:\s*[\d.]+(%|px|rem|em)$/.test(d)
        && !/^--[\w-]+\s*:\s*[\d.]+(%|px|rem|em|fr|deg|s|ms)?$/.test(d));
      if (styling.length) {
        fail('partials', `${f} styles in the markup: ${styling.join('; ')}\n`
          + '    Put it behind a class in styles.css — a deck-local override does not\n'
          + '    travel, and the next paste of this partial loses it.');
      }
    }
    // #/id navigates live and silently dies in the exported PDF.
    if (/href="#\//.test(markup)) {
      fail('partials', `${f} has an href="#/…" link — only the bare #id form survives printing.`);
    }
    // A partial with no <section> cannot be pasted into a deck.
    if (!/<section\b/.test(markup)) {
      fail('partials', `${f} has no <section> — it cannot be pasted into a deck.`);
    }
    // Hardcoded SVG paint is invisible on one of the two surfaces.
    for (const m of markup.matchAll(/(?:fill|stroke)="(#[0-9a-fA-F]{3,8})"/g)) {
      fail('partials', `${f} hardcodes ${m[1]} on an SVG — invisible on one surface.\n`
        + '    Give the SVG geometry only and let its class supply currentColor.');
    }
    // A client's name must never reach the one public path: the names the
    // project lists as "private" in decks.json.
    for (const word of PRIVATE) {
      if (new RegExp('\\b' + word.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&') + '\\b', 'i').test(html)) {
        fail('partials', `${f} names ${word} — shared/ travels into every deck, package and vendored repo.`);
      }
    }
  }
}

/* ------------------------- 5b. rules that lose to reveal.js' own theme */

/* THE TRAP THAT HAS BITTEN FIVE TIMES. reveal.js' theme styles bare elements
   through `.reveal <el>`, which is (0,1,1) — or (0,1,2) for table cells — and
   a rule of ours reaching the same element through ONE class loses every
   property they share. Nothing errors; the declaration is simply discarded,
   so the stylesheet says one thing and the slide does another:

     .dim-footer      lost `margin: … auto` and drifted left by half the
                      leftover space, which looks almost right. It shipped
                      that way in several decks.
     .plan-list       lost `list-style: none` and rendered reveal's bullet
                      AND our tick on every line.
     .dtable td       lost `text-align`, and .dtable th/td lost `padding` and
                      `border-bottom` — so its hairlines came out at
                      currentColor, 0.9 alpha where 0.08 was meant. That is
                      what "the row strokes look a bit off" was.
     .proc-table      lost `border-collapse: separate` outright, so the
                      carefully-reasoned comment above that rule described
                      behaviour the deck never had.

   A TIE IS FINE and is not reported: styles.css loads after the theme, so
   equal specificity means we win. Only a strict loss on a SHARED PROPERTY is
   a failure — without the property check this reports every
   `.value-card h4 { font-size }`, which is a tie, and every
   `.career-logos img { filter }`, which reveal does not set at all.

   REVEAL_THEME is transcribed from the vendored reveal.js named in
   REVEAL_THEME_FROM (shared/vendor/reveal/reveal.css + black.css). Re-derive
   it on a version bump; checkReveal notes when the two disagree. */
const REVEAL_THEME_FROM = '6.0.2';
const REVEAL_THEME = {
  /* element: [specificity of reveal's selector, properties it sets] */
  p: [101, ['line-height', 'margin']],
  a: [101, ['color', 'text-decoration', 'transition', 'position']],
  ul: [101, ['display', 'margin', 'text-align', 'list-style-type']],
  ol: [101, ['display', 'margin', 'text-align', 'list-style-type']],
  img: [101, ['max-height', 'max-width', 'margin']],
  blockquote: [101, ['background', 'box-shadow', 'display', 'font-style',
                     'margin', 'padding', 'position', 'width']],
  pre: [101, ['box-shadow', 'display', 'font-family', 'font-size',
              'line-height', 'margin', 'position', 'text-align', 'width',
              'word-wrap']],
  code: [101, ['font-family', 'tab-size', 'text-transform']],
  table: [101, ['border-collapse', 'border-spacing', 'margin']],
  th: [102, ['border-bottom', 'padding', 'text-align', 'font-weight']],
  td: [102, ['border-bottom', 'padding', 'text-align']],
  h1: [101, ['color', 'font-family', 'font-weight', 'letter-spacing',
             'line-height', 'margin', 'text-shadow', 'text-transform',
             'word-wrap', 'font-size']],
};
for (const h of ['h2', 'h3', 'h4', 'h5', 'h6']) REVEAL_THEME[h] = REVEAL_THEME.h1;

/* Shorthands cover their longhands, so `padding: …` is beaten by reveal's
   `padding` and `border-bottom` is beaten by `border-bottom-color`. */
const EXPANDS = {
  margin: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left'],
  padding: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'],
  'border-bottom': ['border-bottom-width', 'border-bottom-style', 'border-bottom-color'],
  background: ['background-color', 'background-image'],
  'list-style': ['list-style-type', 'list-style-position', 'list-style-image'],
};
const family = prop => [prop, ...(EXPANDS[prop] || []),
  ...Object.entries(EXPANDS).filter(([, v]) => v.includes(prop)).map(([k]) => k)];

function checkRevealCascade() {
  const css = read('shared/engine.css').replace(/\/\*[\s\S]*?\*\//g, '');

  /* Which element each class is actually used on, read out of the partials.
     It is the only way to catch the other half of this trap: `.dim-footer`
     names no element, so specificity alone cannot tell that it sits on a <p>
     and loses `margin` to `.reveal p`. */
  const onTag = {};
  {
    let markup = read('shared/template.html');
    const dir = path.join(ROOT, 'shared', 'slides');
    for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.html'))) {
      markup += fs.readFileSync(path.join(dir, f), 'utf8');
    }
    markup = markup.replace(/<!--[\s\S]*?-->/g, '');
    for (const m of markup.matchAll(/<([a-z][a-z0-9]*)\b[^>]*class="([^"]+)"/gi)) {
      for (const c of m[2].split(/\s+/)) {
        if (c) (onTag[c] ||= new Set()).add(m[1].toLowerCase());
      }
    }
  }
  const latent = [];

  const specOf = sel => {
    const classes = (sel.match(/\.[a-zA-Z][\w-]*|:[a-z-]+(?:\([^)]*\))?|\[[^\]]+\]/g) || [])
      .filter(t => !/^::/.test(t) && !/^:(?:not|is|where)/.test(t)).length;
    const els = (sel.match(/(?:^|[\s>+~])[a-z][a-z0-9]*/g) || []).length;
    return classes * 100 + els;
  };

  for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const props = [...new Set([...m[2].matchAll(/(^|[;{\s])([a-z-]+)\s*:/g)].map(x => x[2]))];
    if (!props.length) continue;
    const sels = m[1].split(',').map(x => x.trim()).filter(Boolean);
    /* If ANY selector in the list is already scoped, the declarations land and
       the rule is fine. .screenshot ships a `.reveal .slides section img`
       twin in the same rule for exactly this reason. */
    if (sels.some(x => /\.reveal|^html/.test(x))) continue;

    for (const sel of sels) {
      if (/^[@%\d]/.test(sel) || sel.includes('%')) continue;
      if (/\.reveal|^html|:root|^:/.test(sel)) continue;          /* already scoped */
      const last = sel.split(/[\s>+~]+/).pop();

      /* (a) the selector names the element itself — `.dtable th`. Precise, so
             this one fails the build. */
      const el = (last.match(/^([a-z][a-z0-9]*)/) || [])[1];
      if (el && REVEAL_THEME[el]) {
        const [theirSpec, theirProps] = REVEAL_THEME[el];
        if (specOf(sel) >= theirSpec) continue;                   /* tie or win */
        const clash = props.filter(p => family(p).some(f => theirProps.includes(f)));
        if (!clash.length) continue;                              /* no overlap */
        fail('cascade', `\`${sel}\` loses to reveal.js' own \`.reveal ${el}\` rule, so `
          + `${clash.length === 1 ? 'this property is' : 'these properties are'} `
          + `silently discarded: ${clash.join(', ')}.\n`
          + `    Scope it past the theme — \`.reveal ${sel}\` — and keep it scoped.\n`
          + '    A tie is fine (styles.css loads later); only losing is the problem.');
        continue;
      }

      /* (b) the selector is class-only and that class sits on an element
             reveal styles — `.dim-footer` on a <p>. Reported, not fatal: see
             the note emitted below. */
      const cls = (last.match(/^\.([a-zA-Z][\w-]*)/) || [])[1];
      if (!cls || !onTag[cls]) continue;
      for (const tag of onTag[cls]) {
        const entry = REVEAL_THEME[tag];
        if (!entry) continue;
        if (specOf(sel) >= entry[0]) continue;
        const clash = props.filter(p => family(p).some(f => entry[1].includes(f)));
        if (clash.length) latent.push(`${sel} on <${tag}> — ${clash.join(', ')}`);
      }
    }
  }

  /* ONE note, not twenty. These are declarations that have never applied: the
     layouts were drawn around reveal's effective values, so `.eyebrow`'s own
     margin-bottom has been dead for as long as it has existed and every deck
     is spaced to reveal's 20px instead. That makes them REAL but LATENT —
     scoping them all in one go moves vertical rhythm on every slide in the
     repo and is a deliberate pass with its own fold sweep, not a fix to slip
     into something else. Listed so the next person can do it on purpose. */
  if (latent.length) {
    note('cascade', `${new Set(latent).size} rule(s) reach an element reveal.js also styles\n`
      + '    through a single class, so they lose the properties below and have\n'
      + '    almost certainly NEVER applied. Not fatal: the layouts were tuned\n'
      + '    around the values reveal actually gives them, so scoping these is a\n'
      + '    deliberate pass with a fold sweep after it.\n      '
      + [...new Set(latent)].join('\n      '));
  }
}

/* ------------------- 6. every component is reachable from the library */

/* A component whose CSS lives here but which no partial demonstrates is
   invisible. The next deck rebuilds it from scratch in its own markup, and
   the hard-won sizing note above it in styles.css is never read by the one
   person it was written for. That is exactly how it went: the SMS thread,
   the scrolling social feed, the animated productivity curve, the score
   dimensions and the annotated-capture comparison were each fully styled,
   used by exactly one deck, and reachable from nothing — while a sixth
   (.career-logos) sat on a literal invert(1) that would have turned every
   client logo white-on-cream the first time someone pressed T.

   A component counts as reachable if any of its classes appears in a
   partial's MARKUP, or is named as .a-class in a partial's COMMENT. The
   comment is the right home for a variant that does not deserve a slide of
   its own — a modifier, a second shape of the same component, the
   profile's reference block — and the library links the partial either way.

   Things that are deliberately not pasteable are listed here with the
   reason, so an unexplained new one is a failure and not a judgement call. */
const COMPONENT_EXCEPTIONS = {
  'theme-toast': 'runtime chrome — scripts.js injects it when T flips the surface',
  'schedule-timer': 'runtime chrome — built from the data-end attributes on the sections',
};

function checkComponentsReachable() {
  const css = read('shared/engine.css');
  const dir = path.join(ROOT, 'shared', 'slides');

  /* What the library makes findable: markup classes, plus any class named in
     a partial's prose. */
  const reachable = new Set();
  let corpus = read('shared/template.html');
  for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.html'))) {
    corpus += fs.readFileSync(path.join(dir, f), 'utf8');
  }
  for (const m of corpus.matchAll(/class="([^"]+)"/g)) {
    m[1].split(/\s+/).forEach(c => c && reachable.add(c));
  }
  for (const m of corpus.matchAll(/\.([a-zA-Z][\w-]*)/g)) reachable.add(m[1]);

  /* Every component in styles.css opens with a banner comment, so the file's
     own structure is the list of components. */
  for (const chunk of css.split(/\/\*\s*=+/).slice(1)) {
    const title = chunk.split('\n')[0].replace(/=+\s*(\*\/)?\s*$/, '').trim().replace(/\s+/g, ' ');
    /* Prose in these comments names classes ("the same exception as
       .dim-bar-fill"), so only count what the block actually DECLARES. */
    const body = chunk.replace(/^[\s\S]*?\*\//, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const declared = new Set();
    for (const m of body.matchAll(/(^|[\s,>+~])\.([a-zA-Z][\w-]*)/gm)) declared.add(m[2]);
    if (!declared.size) continue;
    if ([...declared].some(c => reachable.has(c) || COMPONENT_EXCEPTIONS[c])) continue;
    fail('library', `"${title}" is styled but no partial uses or mentions it —\n`
      + `    ${[...declared].slice(0, 6).join(' ')}${declared.size > 6 ? ' …' : ''}\n`
      + '    Add a partial to shared/slides/ (and to GROUPS in\n'
      + '    tools/build-slide-library.js), or name it in the comment of the\n'
      + '    partial it belongs to. If it is genuinely not pasteable, add it to\n'
      + '    COMPONENT_EXCEPTIONS in tools/check.js WITH the reason.');
  }
}

/* ---------------------------------------- 7. template + theme sanity */

/* An <aside class="notes"> that is never closed. The HTML parser recovers
   at </section>, the notes window still shows the text, and the deck looks
   perfect — so nothing catches it but reading the source. Found one that had
   been shipping in a finished deck.

   It matters because the recovery is the parser's choice, not ours: anything
   added after the note inside that section becomes note content instead of
   slide content, and it disappears from the slide with no error. */
/* A data-format the runtime does not know is shown as a 16:9 deck, with a
   console warning nobody reads — a handout that silently renders at 720px.
   The names are UMAGE_FORMATS in shared/scripts.js, read rather than copied. */
function checkFormats() {
  const { formats } = require('./lib/formats');
  const known = Object.keys(formats());
  for (const deck of deckFolders()) {
    const p = `${deck}/index.html`;
    if (!exists(p)) continue;
    const tag = /<html\b[^>]*>/i.exec(read(p));
    const m = tag && /\sdata-format\s*=\s*["']?([^"'\s>]+)/i.exec(tag[0]);
    if (m && !known.includes(m[1])) {
      fail('formats', `${p} has data-format="${m[1]}", which is not a format.\n`
        + `    Known: ${known.join(', ')} (UMAGE_FORMATS in shared/scripts.js).`);
    }
  }
}

/* Backup slides (data-visibility="uncounted") must come after every counted
   slide. Reveal only adds up the count, the progress bar and the speaker
   view's pacing right when they do — one in the middle numbers the slides
   after it wrong and paces them early, silently. The editor's Backup moves a slide there;
   this catches one marked by hand. */
function checkBackups() {
  for (const deck of deckFolders()) {
    const p = `${deck}/index.html`;
    if (!exists(p)) continue;
    const markup = read(p).replace(/<!--[\s\S]*?-->/g, '');
    let depth = 0, seenBackup = null;
    for (const m of markup.matchAll(/<(\/?)section\b[^>]*>/gi)) {
      if (m[1]) { depth--; continue; }
      if (depth++ > 0) continue;               // a vertical child: its stack decides
      const vis = (/\sdata-visibility\s*=\s*["']?(\w+)/i.exec(m[0]) || [])[1];
      if (vis === 'hidden') continue;           // Reveal deletes it
      if (vis === 'uncounted') { seenBackup = seenBackup || m[0]; continue; }
      if (seenBackup) {
        fail('backups', `${p} has a counted slide after a backup (data-visibility="uncounted").\n`
          + '    Backups go behind the outro; the editor\'s settings (,) → In the deck → Backup moves one there.');
        break;
      }
    }
  }
}

function checkNotes() {
  for (const deck of deckFolders()) {
    const p = `${deck}/index.html`;
    if (!exists(p)) continue;
    /* Comments legitimately mention the tag — shared/template.html explains
       the speaker view in one. */
    const markup = read(p).replace(/<!--[\s\S]*?-->/g, '');
    const open = (markup.match(/<aside\b/g) || []).length;
    const close = (markup.match(/<\/aside>/g) || []).length;
    if (open !== close) {
      fail('notes', `${p} has ${open} <aside> and ${close} </aside>.\n`
        + '    An unclosed speaker note swallows every element after it in that\n'
        + '    section — the slide loses content and nothing reports it.');
    }
  }
}

/* In-document links. An agenda, a contents page or a "see appendix" link is
   written href="#id" — the one form that both navigates live (Reveal goes to
   the slide holding that id) and survives into the PDF as an internal link.
   A typo or a renamed id breaks it silently twice over: live the click does
   nothing, and the PDF has a dead link nobody notices until it is sent.
   #/… (Reveal's own hash) works live only, so it is worth a note. */
function checkLinks() {
  for (const deck of deckFolders()) {
    for (const f of fs.readdirSync(path.join(ROOT, deck)).filter(n => /\.html?$/i.test(n))) {
      const p = `${deck}/${f}`;
      const markup = read(p).replace(/<!--[\s\S]*?-->/g, '');
      const ids = new Set([...markup.matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]));
      const missing = new Set(), revealHash = new Set();
      for (const m of markup.matchAll(/\shref\s*=\s*["']#([^"']*)["']/gi)) {
        const target = m[1];
        if (!target) continue;                         // href="#": a button, not a link
        if (target.startsWith('/')) { revealHash.add('#' + target); continue; }
        let id = target;
        try { id = decodeURIComponent(target); } catch (e) { /* keep it raw */ }
        if (!ids.has(id)) missing.add('#' + target);
      }
      /* The generated library holds partials, not a deck: an agenda partial's
         links name the section ids a real deck gives its dividers. A note. */
      if (missing.size && /^slide-library(\/|$)/.test(deck)) {
        note('links', `${p} links to ${[...missing].join(', ')}, which no slide in the library has —\n`
          + '    a partial pointing at a deck\'s section dividers. Fine in the partial; a deck gives the dividers those ids.');
      } else if (missing.size) {
        fail('links', `${p} links to ${[...missing].join(', ')}, but no element has ${missing.size > 1 ? 'those ids' : 'that id'}.\n`
          + '    The click does nothing live and the PDF carries a dead link — fix the href or put the id on the slide.');
      }
      if (revealHash.size) {
        note('links', `${p} links with Reveal's hash (${[...revealHash].slice(0, 3).join(', ')}${revealHash.size > 3 ? ', …' : ''}) — it works live\n`
          + '    but dies in the PDF. Give the target slide an id and link href="#that-id" instead.');
      }
    }
  }
}

/* Library example copy that nobody has rewritten. The editor's "add a slide"
   (+) pastes a partial with data-draft on every text it brings and on the
   <section>; rewriting a text clears its mark. A deck still carrying marks
   is a deck with "Lorem"-grade copy in it that looks finished — the partials'
   example content is written to look plausible, which is exactly why it is
   easy to present by accident. A note rather than a failure: a draft slide
   mid-work is normal, and the pre-commit hook must not block saving it. */
function checkDrafts() {
  for (const deck of deckFolders()) {
    for (const f of fs.readdirSync(path.join(ROOT, deck)).filter(n => /\.html?$/i.test(n))) {
      const p = `${deck}/${f}`;
      const markup = read(p).replace(/<!--[\s\S]*?-->/g, '');
      const slides = (markup.match(/<section\b[^>]*\sdata-draft=/g) || []).length;
      const texts = (markup.match(/<[a-z][\w-]*\b[^>]*\sdata-draft(?=[\s>\/])/gi) || []).length;
      if (slides || texts) {
        note('drafts', `${p}: ${slides} slide(s) and ${texts} text(s) still carry library example copy (data-draft).\n`
          + '    Write the real copy and remove data-draft as you go — see .claude/skills/apply-review.');
      }
    }
  }
}

function checkTemplate() {
  const tpl = read('shared/template.html');
  if (!/<html[^>]*\sdata-theme="(dark|light)"/.test(tpl)) {
    fail('template', 'shared/template.html has no data-theme on <html> — a scaffolded deck\n'
      + '    would have no declared surface and the T key nothing to return to.');
  }
  // The bug that shipped for months: a nested comment opener closes the block
  // early and the rest of the sentence renders in the corner of every slide.
  const lead = tpl.slice(0, tpl.indexOf('<html'));
  if ((lead.match(/<!--/g) || []).length !== (lead.match(/-->/g) || []).length) {
    fail('template', 'unbalanced comment markers in the template header — a nested "<!--"\n'
      + '    ends the block at the first "-->" and leaks the rest as visible text.');
  }
  // The printed wordmarks (--mark, per surface) are checked with their theme.
}

/* ------------------------------------------------- 7a. reveal.js, vendored */

/* reveal.js lives in shared/vendor/reveal/ and changes only through
   tools/vendor-reveal.js. A deck that still loads it off a CDN is on a
   version nobody tested with this runtime, needs a network to render, and
   is the reason the repo was once five releases behind: the version was
   written into every deck, so nobody bumped it. */
const REVEAL_FILES = ['reveal.js', 'reveal.css', 'black.css', 'notes.js', 'VERSION'];
function checkReveal() {
  const dir = 'shared/vendor/reveal/';
  for (const f of REVEAL_FILES) {
    if (!exists(dir + f)) fail('reveal', `${dir}${f} is missing — run node tools/vendor-reveal.js <version>.`);
  }
  if (exists(dir + 'black.css') && /@font-face|@import/.test(read(dir + 'black.css'))) {
    fail('reveal', `${dir}black.css carries fonts again (an @import or @font-face) — no deck uses\n`
      + '    reveal\'s face, and in 6.x they are 575 KB of base64. Re-run tools/vendor-reveal.js.');
  }
  const version = exists(dir + 'VERSION') ? read(dir + 'VERSION').trim() : '?';
  if (version !== REVEAL_THEME_FROM) {
    note('reveal', `REVEAL_THEME in check.js was transcribed from reveal.js ${REVEAL_THEME_FROM}, `
      + `but ${version} is vendored.\n    Re-derive it from ${dir}black.css and reveal.css, then update REVEAL_THEME_FROM.`);
  }
  for (const rel of ['shared/template.html', ...deckFolders().map(d => d + '/index.html')]) {
    const html = read(rel);
    if (/cdn\.jsdelivr\.net\/npm\/reveal\.js|unpkg\.com\/reveal\.js|cdnjs\.cloudflare\.com\/ajax\/libs\/reveal\.js/.test(html)) {
      fail('reveal', `${rel} loads reveal.js from a CDN — point it at shared/vendor/reveal/\n`
        + '    (reveal.js, reveal.css, black.css, notes.js), as shared/template.html does.');
    }
    for (const m of html.matchAll(/(?:src|href)="((?:\.\.\/)+shared\/vendor\/reveal\/[^"]+)"/g)) {
      if (!fs.existsSync(path.resolve(ROOT, path.dirname(rel), m[1]))) {
        fail('reveal', `${rel} names ${m[1]}, which does not exist — wrong depth of ../ ?`);
      }
    }
  }
}

/* ------------------------------------------------- 7b. the theme contract */

/* A theme is a brand: shared/themes/<name>/theme.css, loaded after
   styles.css and winning by order (see the header of themes/default/theme.css).
   ITS FAILURE MODE IS FALLING BACK, NOT BREAKING. The default theme is always
   loaded underneath, so a brand that forgets --subtle on paper does not error —
   it quietly renders the default's grey on its own colour, and nobody notices
   until a slide that uses it is on a projector. So the palette has to be
   complete on BOTH surfaces, in every theme, and the text tokens have to
   read against the surfaces they sit on. */
const THEME_PALETTE = [
  '--brand', '--brand-text', '--brand-soft', '--brand-glow', '--on-brand',
  '--ink', '--canvas', '--elevated', '--surface', '--texture', '--mark', '--logo-invert',
  '--body', '--muted', '--subtle',
  '--fg', '--fga', '--bc', '--bca', '--sh', '--sha', '--ob',
  '--ok', '--ok-soft', '--warn', '--bad', '--bad-quiet', '--info',
];
/* Brand-level knobs. The default theme must declare every one (it is
   everybody's fallback); another theme inheriting one is legitimate and only noted. */
const THEME_KNOBS = [
  '--font-sans', '--font-mono', '--font-label', '--label-k',
  '--w-strong', '--w-heavy', '--h-tracking', '--h2-tracking', '--body-lh', '--h-scale',
  '--radius-k', '--mark-ratio', '--mark-size', '--mark-corner',
];
const THEME_DARK = ':root,\n[data-theme="light"] [data-theme="dark"]';
const THEME_LIGHT = '[data-theme="light"] {';
/* Text against the surfaces it sits on. Body copy and anything set small
   must clear WCAG AA (4.5); --subtle is captions and labels, and the paper
   value is the report system's locked --ink-4 at 3.2, so it fails only
   under 3 and is noted under 4.5. */
const THEME_CONTRAST = [['--ink', 4.5], ['--body', 4.5], ['--muted', 4.5],
  ['--brand-text', 4.5], ['--subtle', 3]];

function parseColour(v) {
  v = v.trim().toLowerCase();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(v);
  if (m) {
    const h = m[1].length === 3 ? m[1].replace(/./g, c => c + c) : m[1];
    return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)).concat(1);
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/.exec(v);
  if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
  return null;
}
function over(fg, bg) { return fg.slice(0, 3).map((c, i) => c * fg[3] + bg[i] * (1 - fg[3])); }
function luminance(rgb) {
  const [r, g, b] = rgb.map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

function themeNames() {
  const dir = path.join(ROOT, 'shared/themes');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'theme.css')))
    .map(e => e.name).sort();
}

/* The project's default theme: what shared/theme.css imports, and the name
   it declares as --default-theme (scripts.js tells "the default" from a
   brand a deck asked for by that name). */
function defaultTheme() {
  if (!exists('shared/theme.css')) return null;
  const css = read('shared/theme.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const imp = (/@import url\("themes\/([\w-]+)\/theme\.css"\)/.exec(css) || [])[1] || null;
  const name = (/--default-theme:\s*["']?([\w-]+)/.exec(css) || [])[1] || null;
  return { imp, name };
}

function checkThemes() {
  const names = themeNames();
  const def = defaultTheme();
  const DEF = def && def.imp;
  if (!def) {
    fail('themes', 'shared/theme.css is missing — it is the project\'s default theme, and\n'
      + '    styles.css imports it. Without it no deck has a palette.');
    return;
  }
  if (!DEF || !names.includes(DEF)) {
    fail('themes', `shared/theme.css imports ${DEF ? `themes/${DEF}/theme.css, which does not exist` : 'no themes/<name>/theme.css'} —\n`
      + '    every deck\'s default palette comes from there.');
    return;
  }
  if (def.name !== DEF) {
    fail('themes', `shared/theme.css imports themes/${DEF}/ but declares --default-theme: ${def.name || '(none)'} —\n`
      + '    they must name the same theme, or the runtime takes the default for a brand.');
  }
  const styles = read('shared/styles.css');
  if (!/^\s*@import url\("theme\.css"\);/m.test(styles.replace(/\/\*[\s\S]*?\*\//g, ''))) {
    fail('themes', 'shared/styles.css no longer @imports theme.css first —\n'
      + '    a deck without a brand theme would have no palette at all.');
  }
  /* THE ORDER IS THE CASCADE: the project's CSS after the engine's, so a
     project rule that ties an engine rule wins. Before 0.3 styles.css held
     the engine's rules itself and imported project.css above them, and
     every tie went to the engine without a word (see styles.css's header). */
  const imports = [...styles.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@import url\("([^"]+)"\)/g)].map(m => m[1]);
  const ORDER = ['theme.css', 'engine.css', 'project.css', 'local.css'];
  if (imports.join() !== ORDER.join()) {
    fail('themes', `shared/styles.css imports ${imports.join(', ') || 'nothing'} — it must import exactly\n`
      + `    ${ORDER.join(', ')}, in that order: the project's CSS after the engine's.\n`
      + '    An older or edited styles.css: decks update --force brings it back.');
  }
  for (const name of names) {
    const css = read(`shared/themes/${name}/theme.css`);
    if (/--default-theme\s*:/.test(css.replace(/\/\*[\s\S]*?\*\//g, ''))) {
      fail('themes', `shared/themes/${name}/theme.css declares --default-theme — only shared/theme.css may:\n`
        + '    a brand linked after styles.css would otherwise rename the default.');
    }
  }
  const umageDarkSel = (() => {
    const css = read(`shared/themes/${DEF}/theme.css`);
    const i = css.indexOf(THEME_DARK);
    return i < 0 ? null : css.slice(i, css.indexOf('{', i)).trim();
  })();

  for (const name of names) {
    const rel = `shared/themes/${name}/theme.css`;
    const css = read(rel);
    const dark = tokensIn(css, THEME_DARK);
    const light = tokensIn(css, THEME_LIGHT);
    const brand = tokensIn(css, ':root {');
    if (!dark || !light) {
      fail('themes', `${rel} needs a dark block opening "${THEME_DARK.replace('\n', ' ')}" and a\n`
        + `    paper block "${THEME_LIGHT}" — the same selectors as themes/${DEF}, or it does\n`
        + `    not win the cascade where ${DEF} does (dark islands, slides against the grain).`);
      continue;
    }
    // Same island list as umage, or a dark phone in a paper deck of this brand
    // takes umage's dark palette instead of its own.
    const sel = css.slice(css.indexOf(THEME_DARK), css.indexOf('{', css.indexOf(THEME_DARK))).trim();
    if (umageDarkSel && sel !== umageDarkSel) {
      fail('themes', `${rel}: the dark block's selector list differs from themes/${DEF} —\n`
        + `    it must be exactly:\n      ${umageDarkSel.replace(/\n/g, '\n      ')}\n`
        + '    Something that must stay dark on paper (a phone or terminal mock) needs no\n'
        + '    selector here: put data-theme="dark" on its element (in the partial) and it\n'
        + '    is already a dark island, in every theme ("Light and dark" in DECKS.md).');
    }
    for (const [surface, toks] of [['dark', dark], ['paper', light]]) {
      const missing = THEME_PALETTE.filter(t => toks[t] === undefined);
      if (missing.length) {
        fail('themes', `${rel} ${surface} block is missing ${missing.join(', ')} — it would\n`
          + `    silently fall back to ${DEF}'s value on that surface.`);
      }
      // Text contrast against the slide and against a card.
      for (const bgTok of ['--canvas', '--elevated']) {
        const bg = parseColour(toks[bgTok] || '');
        if (!bg) continue;
        for (const [tok, min] of THEME_CONTRAST) {
          const fg = parseColour(toks[tok] || '');
          if (!fg) continue;
          const r = contrast(over(fg, bg), bg.slice(0, 3));
          const msg = `${rel} ${surface}: ${tok} on ${bgTok} is ${r.toFixed(2)}:1`;
          if (r < min) fail('themes', `${msg} — under ${min}. Text that cannot be read is not a style.`);
          else if (r < 4.5) note('themes', `${msg} (passes the ${min} floor for captions, under AA 4.5)`);
        }
      }
      // The wordmark files exist, and are flat-filled (an external
      // background-image cannot inherit currentColor).
      const mark = /url\("?([^")]+)"?\)/.exec(toks['--mark'] || '');
      if (mark) {
        const f = `shared/themes/${name}/${mark[1]}`;
        if (!exists(f)) fail('themes', `${rel} ${surface}: --mark names ${mark[1]}, which is not in the theme folder.`);
        else if (/currentColor/i.test(read(f))) {
          fail('themes', `${f} uses currentColor — it is drawn as a background-image, which\n`
            + '    cannot inherit a colour. Give it a flat fill per surface.');
        }
      }
    }
    const knobsMissing = THEME_KNOBS.filter(t => !brand || brand[t] === undefined);
    if (knobsMissing.length) {
      if (name === DEF) fail('themes', `${rel} :root is missing ${knobsMissing.join(', ')} — the default theme is\n`
        + '    every theme\'s fallback, so it has to declare every knob.');
      else note('themes', `${name} inherits ${knobsMissing.join(', ')} from ${DEF}.`);
    }
    // Every url() in the file resolves (fonts, marks).
    for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
      if (/^(data:|https?:)/.test(m[1])) continue;
      if (!exists(`shared/themes/${name}/${m[1]}`)) fail('themes', `${rel} names ${m[1]}, which does not exist.`);
    }
    // Outside the token blocks a theme is held to the same rule as styles.css:
    // no literal colours. A component override that names a hex is exactly
    // the thing that stops working when the surface flips.
    let rest = css.replace(/\/\*[\s\S]*?\*\//g, '');
    rest = rest.replace(/(^|\n)(:root,[^{]*|\[data-theme="light"\]\s*)\{[^}]*\}/g, '');
    rest = rest.replace(/@font-face\s*\{[^}]*\}/g, '');
    const lits = [...new Set([...rest.matchAll(/rgba?\(\s*[\d.,%\s/]+\)|#[0-9a-fA-F]{3,8}\b/g)].map(m => m[0]))];
    if (lits.length) {
      fail('themes', `${rel}: literal colour(s) outside the palette blocks: ${lits.join(', ')}.\n`
        + '    Declare a token in both palette blocks and name it instead.');
    }
  }

  // Decks: the attribute and the stylesheet say the same thing.
  for (const deck of deckFolders()) {
    const html = read(`${deck}/index.html`);
    const attr = (/<html[^>]*\sdata-brand="([^"]*)"/.exec(html) || [])[1] || '';
    const linked = [...html.matchAll(/<link[^>]+href="[^"]*shared\/themes\/([\w-]+)\/theme\.css"/g)].map(m => m[1]);
    if (!html.includes('shared/styles.css')) continue;   // a self-contained deck
    if (attr && attr !== DEF && !names.includes(attr)) {
      fail('themes', `${deck}: data-brand="${attr}" but there is no shared/themes/${attr}/.`);
    }
    if (attr && attr !== DEF && !linked.includes(attr)) {
      fail('themes', `${deck}: data-brand="${attr}" but the deck does not link\n`
        + `    shared/themes/${attr}/theme.css — it renders ${DEF} until scripts.js\n`
        + '    patches it in, which is a flash on screen and a race in print.');
    }
    for (const l of linked) {
      if (l === DEF) fail('themes', `${deck}: links themes/${DEF}/theme.css — it is the default, styles.css already imports it.`);
      else if (l !== attr) fail('themes', `${deck}: links themes/${l}/theme.css but says data-brand="${attr || DEF}".`);
    }
    if (linked.length > 1) fail('themes', `${deck}: links ${linked.length} brand themes; a deck wears one.`);
  }
}

/* ------------------------------------------------ 9. the visual sweep */

/* A decks repo's design (lib/design.js): fetched, and what this repo has
   changed in it — a note while it waits to go back, a failure where the
   repo may not extend its design. */
function checkDesign() {
  if (PROJECT.mode !== 'decks') return;
  const design = require('./lib/design');
  if (!design.designsOf(ROOT, PROJECT.config).length) return fail('design', 'decks.json "mode": "decks" names no "design" (a git URL).');
  if (!design.readManifest(ROOT)) return fail('design', 'the design is not here yet: run decks update.');
  for (const x of design.extensions(ROOT, PROJECT.config)) {
    const what = x.kind === 'css' ? 'CSS in shared/local.css' : x.kind === 'js' ? 'code in shared/local.js' : `${x.kind === 'new' ? 'new' : 'changed'}: ${x.rel}`;
    if (!PROJECT.extend) fail('design', `${what}, but decks.json "extend" is false: this repo uses its design as it is. Move it to the design repo, or take the design's copy (decks update --force).`);
    else if (!x.sent) note('design', `${what} — not in the design yet (decks design contribute)`);
  }
}

async function checkVisual() {
  const { withChrome, evaluate, waitFor, sleep, deckMetrics, READY_LIVE }
    = require('./lib/chrome');
  // This project's studio if it is up, else our own server for the sweep.
  const srv = await require('./lib/static').projectServer(ROOT);
  const only = (() => {
    const i = process.argv.indexOf('--deck');
    return i > 0 ? process.argv[i + 1] : null;
  })();
  const decks = only ? [only] : deckFolders();

  for (const deck of decks) {
    /* --brand <name> sweeps the deck as another theme (?brand= preview):
       the slide library under a brand is every partial in that identity,
       and a wider face is exactly what pushes a heading onto two lines. */
    const brand = (() => { const i = process.argv.indexOf('--brand'); return i > 0 ? process.argv[i + 1] : null; })();
    const url = `${srv.origin}/${deck}/${brand ? '?brand=' + brand : ''}`;
    const probe = await fetch(url).catch(() => null);
    if (!probe || !probe.ok) {
      note('visual', `skipped ${deck} — not reachable at ${url}`);
      continue;
    }
    /* Not every page in a project is a Reveal deck. A deck authored on its
       own slide engine before the shared layer existed is one, and this whole sweep drives Reveal's API — so it reported
       "deck never became ready" on every single run. A permanent failure
       nobody can act on is how a checker gets ignored.
       Test for Reveal's ROOT ELEMENT, not for the word "reveal": every deck
       here is full of .auto-reveal, so a word match skips nothing — or, if
       the regex is subtly broken, silently skips everything and reports all
       green, which is how this very line first shipped. */
    const markup = await probe.text().catch(() => '');
    if (!markup.includes('class="reveal"')) {
      note('visual', `skipped ${deck} — no Reveal root element, so the fold sweep and\n`
        + '    the overview-grid check do not apply. Look at that one by eye.');
      continue;
    }
    /* A PAGED FORMAT (data-format="a4", "carousel", …) is measured in its
       slides view, one page at a time at the canvas size, against its own
       height. The page view fixes every page at that height and clips, so
       overflow cannot be read there — the same reason this never measures
       a viewport rect. */
    const fmt = require('./lib/formats').formatOf(markup);
    const paged = fmt.kind !== 'deck';
    const sweepUrl = paged ? url + (url.includes('?') ? '&' : '?') + 'view=slides' : url;
    for (const theme of ['dark', 'light']) {
      let over;
      try {
        over = await withChrome(sweepUrl, async client => {
          await deckMetrics(client, fmt.w, fmt.h);
          if (!await waitFor(client, READY_LIVE, { tries: 100 })) {
            throw new Error('deck never became ready');
          }
          await evaluate(client, `(() => {
            try { sessionStorage.setItem('umage-theme', '${theme}'); } catch (e) {}
            document.documentElement.setAttribute('data-theme', '${theme}');
            window.dispatchEvent(new CustomEvent('umage:theme', { detail: { theme: '${theme}' } }));
          })()`);
          await sleep(300);
          // offsetHeight is DECK pixels, pre-transform: the honest test
          // against the 720 Reveal renders into. A viewport rect is not,
          // and comparing one to 720 is how this measurement goes wrong.
          return evaluate(client, `(async () => {
            const bad = [];
            const n = Reveal.getTotalSlides();
            for (let i = 0; i < n; i++) {
              Reveal.slide(i, 0, 99);
              await new Promise(r => setTimeout(r, 360));
              const s = Reveal.getCurrentSlide();
              if (s.offsetHeight > ${fmt.h}) {
                bad.push({ i, id: s.id || '', over: s.offsetHeight - ${fmt.h} });
              }
            }
            return bad;
          })()`);
        }, { width: fmt.w, height: fmt.h });
      } catch (e) {
        fail('visual', `${deck} [${theme}]: ${e.message}`);
        continue;
      }
      for (const b of over) {
        fail('visual', `${deck} [${theme}] slide ${b.i}${b.id ? ` (#${b.id})` : ''} `
          + `runs ${b.over}px past the fold — that much is cut off, silently.`);
      }
      if (!over.length) console.log(`  ok  ${deck} [${theme}]${paged ? ` (${fmt.name})` : ''}`);
    }
    /* A paged document has no overview grid: its page view replaces it. */
    if (paged) continue;

    /* THE OVERVIEW GRID ACTUALLY DRAWS SOMETHING. Escape used to open a page
       of empty outlined rectangles, because the custom slide transitions hide
       every .past and .future slide with !important and nothing undid it for
       the grid. It is a state nobody looks at while building a deck and every
       presenter reaches for mid-talk, so it is worth a machine check: open it,
       and assert that no section is left hidden and that the fade-in content
       is actually painted. */
    let grid;
    try {
      grid = await withChrome(url, async client => {
        await deckMetrics(client, 1600, 900);
        if (!await waitFor(client, READY_LIVE, { tries: 100 })) {
          throw new Error('deck never became ready');
        }
        await evaluate(client, 'Reveal.slide(0,0,0)');
        await sleep(400);
        await evaluate(client, 'Reveal.toggleOverview()');
        await sleep(1200);
        return evaluate(client, `(() => {
          const secs = [...document.querySelectorAll('.reveal .slides > section')];

          /* MEASURE ONLY WHAT REVEAL LAID OUT. Reveal lazy-loads: its
             updateSlidesVisibility() puts an inline display:none on every
             slide outside the view distance, so a 70-slide deck has ~10
             positioned thumbnails and the rest are 0x0 at x=0. Those are
             neither stacked nor hidden — they are out of layout entirely,
             and they render the moment you scroll to them.

             Counting them was this check's own bug: it asserted one distinct
             x PER SLIDE IN THE DECK, which lazy loading makes impossible, so
             it failed on every deck over ~10 slides and blamed the wrong
             thing ("an !important transform of ours"). A checker that cries
             wolf on a healthy deck gets ignored, which costs more than not
             having it. Note that a display:none slide still reports
             visibility:visible and opacity:1, so it slips past a hidden
             test — filter first, then measure. */
          const laid = secs.filter(s => s.style.display !== 'none');

          const hidden = laid.filter(s => {
            const c = getComputedStyle(s);
            return c.visibility === 'hidden' || +c.opacity < 0.9;
          }).length;

          /* Every laid-out thumbnail gets its own grid column. When one of
             our !important transforms beats the inline one Reveal sets, they
             all collapse onto a single spot — that is the bug this exists
             for, and it shows as one distinct x for a dozen slides. */
          const xs = new Set(laid.map(s => Math.round(s.getBoundingClientRect().x)));

          const fades = [...document.querySelectorAll('.auto-reveal')].filter(e => {
            const sec = e.closest('section');
            return sec && sec.style.display !== 'none';
          });
          /* Measured against the element's own arrival target, --ar-opacity:
             a dimmed rung (.layer-rung, a "prior" row) lands at 0.4–0.7 on
             purpose, and counting it as unpainted failed every deck that put
             a layer-stack where the grid could see it. */
          const unpainted = fades.filter(e => {
            const c = getComputedStyle(e);
            const target = parseFloat(c.getPropertyValue('--ar-opacity')) || 1;
            return +c.opacity < 0.9 * target || c.visibility === 'hidden';
          }).length;
          return { total: secs.length, laid: laid.length, hidden, distinctX: xs.size,
                   fades: fades.length, unpainted,
                   showAll: document.documentElement.classList.contains('show-all') };
        })()`);
      }, { width: 1600, height: 900 });
    } catch (e) {
      fail('visual', `${deck}: overview grid — ${e.message}`);
      continue;
    }
    if (!grid.showAll) {
      fail('visual', `${deck}: the overview did not set html.show-all, so every slide `
        + 'stays in its mid-presentation state. Check initShowAll in scripts.js.');
    }
    if (grid.hidden) {
      fail('visual', `${deck}: ${grid.hidden} of the ${grid.laid} laid-out slides are `
        + 'invisible in the overview grid (Escape) — it opens as a page of empty rectangles.');
    }
    /* Laid out, not total — see the note in the probe. */
    if (grid.laid > 1 && grid.distinctX < grid.laid) {
      fail('visual', `${deck}: the overview grid has ${grid.distinctX} distinct slide `
        + `positions for the ${grid.laid} slides Reveal laid out, so `
        + `${grid.laid - grid.distinctX} of them are stacked on top of each other — an `
        + '!important transform of ours is beating the inline one Reveal positions each '
        + 'thumbnail with. Such a rule has to NOT APPLY (html:not(.show-all)); no override '
        + 'can fix it, because any value we win with is the wrong one.');
    }
    if (grid.unpainted) {
      fail('visual', `${deck}: ${grid.unpainted} of ${grid.fades} fade-in elements are still `
        + 'invisible in the overview grid. html.show-all should be pinning them.');
    }
    if (grid.laid < 2) {
      fail('visual', `${deck}: only ${grid.laid} slide(s) were laid out in the overview, so `
        + 'there was nothing to measure — the grid never opened.');
    }
    if (!grid.hidden && !grid.unpainted && grid.laid > 1 && grid.distinctX >= grid.laid) {
      console.log(`  ok  ${deck} [overview grid — ${grid.laid} of ${grid.total} laid out]`);
    }
  }
  await srv.close();
}

/* ------------------------------------------------------------------ main */

/* The tool's own repo also checks the runtime itself: the generated slide
   docs, the colour audit of styles.css, the reveal cascade, and that every
   component has a partial. In a project those files are the tool's,
   vendored — a finding there is the tool's to fix, not the project's. */
const MAINTAINER = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).name === '@umage.ai/decks'; }
  catch (e) { return false; }
})();

(async () => {
  if (MAINTAINER || exists('slide-library/index.html')) checkLibrary();
  if (MAINTAINER) {
    checkSlideDocs();
    checkColours();
    checkRevealCascade();
    checkComponentsReachable();
  }
  checkPartials();
  checkNotes();
  checkLinks();
  checkFormats();
  checkBackups();
  checkDrafts();
  checkTemplate();
  checkReveal();
  checkThemes();
  checkDesign();
  // The project's own checks (decks.json "checks"): a module exporting one function.
  if (PROJECT.checks) {
    try { require(path.join(ROOT, PROJECT.checks))({ root: ROOT, read, exists, fail, note, tokensIn, deckFolders }); }
    catch (err) { fail('project', `${PROJECT.checks} threw: ${err.message}`); }
  }

  if (process.argv.includes('--visual')) {
    console.log('Visual sweep (both themes, every deck) — this drives Chrome and takes a while.');
    await checkVisual();
  }

  const byCheck = {};
  for (const p of problems) (byCheck[p.check] ||= []).push(p.msg);
  for (const [name, msgs] of Object.entries(byCheck)) {
    console.error(`\n✗ ${name}`);
    for (const m of msgs) console.error('  - ' + m);
  }
  if (notes.length) {
    console.error('\n· worth a look (not failures)');
    for (const n of notes) console.error(`  - [${n.check}] ${n.msg}`);
  }

  if (!problems.length) {
    console.log('\nAll checks passed'
      + (process.argv.includes('--visual') ? '.' : ' — add --visual for the overflow sweep.'));
    process.exit(0);
  }
  console.error(`\n${problems.length} problem(s).`);
  process.exit(1);
})();
