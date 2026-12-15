/* ============================================================
   Redline in the studio
   ------------------------------------------------------------
   Redline (github.com/umage-ai/redline) is the review overlay every deck
   the studio serves carries: comment / text / sketch, plus our deck tools
   as an overlay extension (shared/redline.ext.js and shared/redline/:
   + Slide, Settings, switcher, preview).

   WHERE IT COMES FROM, first match:
     1. REDLINE_DIR, when set — a built checkout, for working on Redline;
     2. the @umage.ai/redline dependency of this package.
   Neither (a broken install): the studio still serves and live-reloads,
   with no review tools, and says so in its first lines.

   WHICH PAGES (pageKind, wantsOverlay): every full HTML document in the
   project. A DECK (it loads shared/scripts.js) gets Redline as it always
   has, opened by the deck's own E / C / K and carrying the deck tools. Any
   other page — a print REPORT (it links a report stylesheet), or any PAGE
   with <html> and <body> — gets Redline alone: comment, text, sketch, its
   launcher button, and E / C / K from PAGE_BOOT below. The deck extension
   is loaded there too (Redline lists it for every page) and steps aside
   at once: no Reveal, no deck tools.

   Not injected into: fragments (no <html> or <body>: the slide partials),
   pages that opt out with <meta name="decks-redline" content="off">,
   generated or copied output (screenshots/, .shots/, package/, .redline/,
   .decks/, node_modules/), ?print-pdf and ?present, and headless Chrome —
   the export, shoot and check tools use a running studio, and an overlay in
   a PDF or a screenshot is a bug. `?redline` on the URL forces it in
   headless Chrome (the tests use that).
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const REPO = require('./project').load().root;

/* Where Redline's built server entry is, or null (with the places tried). */
function findRedline() {
  const tried = [];
  if (process.env.REDLINE_DIR) {
    const dir = path.resolve(process.env.REDLINE_DIR);
    const file = path.join(dir, 'dist', 'server.js');
    tried.push(file);
    return fs.existsSync(file) ? { dir, file, tried } : { dir: null, file: null, tried };
  }
  try {
    const pkg = require.resolve('@umage.ai/redline/package.json', { paths: [path.join(__dirname, '..', '..')] });
    const dir = path.dirname(pkg);
    const file = path.join(dir, 'dist', 'server.js');
    tried.push(file);
    if (fs.existsSync(file)) return { dir, file, tried };
  } catch (e) { tried.push('the @umage.ai/redline dependency (not installed — npm install)'); }
  return { dir: null, file: null, tried };
}

/* ----- The agent toolbar -----
   @umage.ai/redline-agent (Redline 0.9+): the agent CLI (Claude Code by
   default) runs on the studio, driven from Redline's toolbar — Agent in the
   bar, Alt+Shift+A from anywhere: Apply notes, its questions in a card, its
   terminal, live status. This machine only (the package checks its callers).

   decks.json "agent": absent = on when the package is installed; false =
   off; true, "codex" or Redline's agent options = on with those (decks'
   instructions below unless you give your own).

   WHERE IT COMES FROM, first match: REDLINE_DIR's agent/ (a built checkout,
   beside its dist/); the project's node_modules; this package's. Handed to
   Redline as a plugin, so Redline never has to guess where it lives. */
const AGENT_PACKAGE = '@umage.ai/redline-agent';

/* What the sessions the studio starts are told, on top of the project's
   CLAUDE.md / AGENTS.md. Kept to what a session started from a deck needs. */
const AGENT_INSTRUCTIONS = [
  'You were started from the agent toolbar in the decks studio, which is running and showing the deck to the person who started you: live reload puts every save on their screen.',
  'The Redline notes you are handed are in .redline/ (one markdown file per slide, screenshots in .redline/assets/). Work them the way the apply-review skill says.',
  'A note whose page is a report or another HTML page that is not a deck (no #slide in its page key) is about that file: change the page itself, keeping its own stylesheet and structure.',
  'Read shared/docs/DECKS.md before changing a deck, and shared/docs/slides/<partial>.md before adding or reshaping a slide. Never edit shared/: `decks update` owns it.',
  'After a change, run `npx decks check --visual` and fix any slide it reports past the fold.',
  'Do not commit, push or publish.',
].join('\n\n');

/* The toolbar's prompts. Redline hands a prompt the open notes of the
   current page ({ids}), and a deck keys every slide as its own page
   (redline.ext.js: "/my-deck#agenda"), so the first button is this slide's
   notes. The second, under "More prompts", is the whole deck: no {ids}, so
   the session finds the notes itself (list_notes) and tags each with
   working_on as it goes. */
const AGENT_COMMANDS = [
  // {ids}: every open note in the project (Redline 0.11), or this slide's with ⚙ › Notes.
  { label: 'Apply notes', title: 'Apply the open notes (every slide, or this one: ⚙ › Notes)',
    prompt: 'Apply the open Redline notes {ids} on {pages}, following the apply-review skill. Mark each one done when it is applied.' },
  { label: 'Apply all notes in this deck', title: 'Apply the open notes on every slide of this deck, not only this one',
    prompt: 'Apply every open Redline note in this deck, on every slide, not only the one on screen ({page}). The deck is the part before the #: list the open notes (list_notes) and take every one whose page starts with that path. Work them slide by slide, following the apply-review skill; call working_on for each note as you start it and mark it done when it is applied. Run `npx decks check --visual` once at the end.' },
];

function findAgent(root = REPO) {
  const tried = [];
  if (process.env.REDLINE_DIR) {
    const dir = path.join(path.resolve(process.env.REDLINE_DIR), 'agent');
    const file = path.join(dir, 'dist', 'index.cjs');
    tried.push(file);
    if (fs.existsSync(file)) return { dir, file, tried };
  }
  for (const from of [root, path.join(__dirname, '..', '..')]) {
    try {
      const pkg = require.resolve(`${AGENT_PACKAGE}/package.json`, { paths: [from] });
      const dir = path.dirname(pkg);
      const main = require(pkg).main || './dist/index.cjs';
      const file = path.join(dir, main);
      tried.push(file);
      if (fs.existsSync(file)) return { dir, file, tried };
    } catch (e) { tried.push(`${AGENT_PACKAGE} from ${from}`); }
  }
  return { dir: null, file: null, tried };
}

/* The `agent` option for Redline, or null and why not. serverFile: Redline's
   build, which must know the option (0.9+; an older one ignores it silently). */
function agentOption(config, serverFile) {
  const want = config.agent;
  if (want === false) return { agent: null, why: 'off in decks.json' };
  const found = findAgent();
  if (!found.file) {
    return { agent: null, why: want === undefined ? `not installed (npm i -D ${AGENT_PACKAGE})`
      : `decks.json asks for it but ${AGENT_PACKAGE} is not installed (npm i -D ${AGENT_PACKAGE})` };
  }
  let knows = false;
  try { knows = fs.readFileSync(serverFile, 'utf8').includes(AGENT_PACKAGE); } catch (e) { /* no */ }
  if (!knows) return { agent: null, why: `this Redline is too old for it (needs 0.9+; ${serverFile})` };
  let mod;
  try { mod = require(found.file); } catch (e) { return { agent: null, why: `could not load ${found.file}: ${e.message}` }; }
  if (typeof mod.agent !== 'function') return { agent: null, why: `${found.file} has no agent()` };
  const opts = want === true || want === undefined ? {} : typeof want === 'string' ? { command: want } : { ...want };
  if (opts.instructions === undefined) opts.instructions = AGENT_INSTRUCTIONS;
  if (opts.commands === undefined) opts.commands = AGENT_COMMANDS;
  // The Agent keeps its own A (+ Slide is +, shared/redline.ext.js).
  try { return { agent: mod.agent(opts), label: opts.label || opts.command || 'claude', dir: found.dir, why: null }; }
  catch (e) { return { agent: null, why: `agent() refused its options: ${e.message}` }; }
}

/* After a direct edit, clear the edited text's data-draft mark — and the
   section's data-draft="<partial>" once it holds no marked text — the way
   the classic editor's E does. Library copy carries the mark until a person
   has written over it (+ Slide, in shared/redline/add.js). Text in, text out. */
function clearDraft(src, line, tag) {
  // Split on LF only: lines keep any CR, so mixed line endings count like Redline counts.
  const lines = src.split('\n');
  const at = lines[line - 1];
  if (at === undefined) return src;
  const re = new RegExp(`<${tag}(?=[\\s/>])[^>]*>`, 'gi');
  let changed = false;
  lines[line - 1] = at.replace(re, t => {
    if (changed || !/\sdata-draft(?=[\s=>\/])/.test(t)) return t;
    changed = true;
    return t.replace(/\sdata-draft(="[^"]*")?(?=[\s>\/])/, '');
  });
  if (!changed) return src;
  src = lines.join('\n');
  // The innermost section around that line: the last <section before it.
  const offset = lines.slice(0, line - 1).join('\n').length;
  const start = src.lastIndexOf('<section', offset);
  const end = src.indexOf('</section>', offset);
  if (start >= 0 && end > start) {
    const open = src.slice(start, src.indexOf('>', start) + 1);
    const body = src.slice(start + open.length, end);
    if (/\sdata-draft=/.test(open) && !/\sdata-draft(?=[\s=>\/])/.test(body)) {
      src = src.slice(0, start) + open.replace(/\sdata-draft="[^"]*"/, '') + src.slice(start + open.length);
    }
  }
  return src;
}

/* What a project HTML file is, from its text: 'deck' (loads
   shared/scripts.js: a presentation or a paged document), 'report' (a
   print report: links a stylesheet named *report*.css), 'page' (any other
   full document), 'fragment' (no <html> or <body>: a partial) or 'off'
   (<meta name="decks-redline" content="off">). The studio's lists label
   pages by it; the overlay goes on deck, report and page. */
const OPT_OUT = /<meta\s[^>]*name\s*=\s*["']?decks-redline["']?[^>]*content\s*=\s*["']?off\b|<meta\s[^>]*content\s*=\s*["']?off["']?[^>]*name\s*=\s*["']?decks-redline\b/i;
function pageKind(text) {
  text = String(text || '');
  // Comments out of the way: a commented-out <html> or <meta> does not count.
  const live = text.replace(/<!--[\s\S]*?-->/g, '');
  if (OPT_OUT.test(live)) return 'off';
  if (/shared\/scripts\.js/.test(text)) return 'deck';
  if (!/<html[\s>]/i.test(live) || !/<body[\s>]/i.test(live)) return 'fragment';
  if (/<link\b[^>]*\bhref\s*=\s*["']?[^"'\s>]*report[^"'\s>\/]*\.css/i.test(live)) return 'report';
  return 'page';
}

/* Folders whose HTML is generated or copied, never a page to review. */
const NOT_REVIEWED = /(^|\/)(screenshots|\.shots|package|node_modules|\.redline|\.decks|\.git)\//;

/* Should this page get the overlay? abs: the file about to be served.
   The page's kind when it should ('deck', 'report', 'page'), else false. */
function wantsOverlay(req, u, abs) {
  if (req.method !== 'GET' || !/\.html?$/i.test(abs)) return false;
  const q = u.searchParams;
  if (q.has('print-pdf') || q.has('present')) return false;
  if (/HeadlessChrome/.test(String(req.headers['user-agent'] || '')) && !q.has('redline')) return false;
  let kind;
  try { kind = pageKind(fs.readFileSync(abs, 'utf8')); } catch (e) { return false; }
  if (kind === 'deck') return kind;   // as before: a deck is reviewed wherever it is served from
  if (kind !== 'report' && kind !== 'page') return false;
  const rel = path.relative(REPO, abs).replace(/\\/g, '/');
  if (rel.startsWith('..') || NOT_REVIEWED.test(rel)) return false;
  return kind;
}

/* What a report or a page gets before Redline's own script tag (the
   studio adds it to the response, never to the file). A deck opens Redline
   with its own keys (shared/scripts.js) and has no launcher; a page has
   neither, so: Redline's launcher button, and E / C / K open it in text,
   comment or sketch mode — the deck's keys, so a reviewer moves between a
   deck and a report without relearning. C and K only while Redline is
   closed (open, they are its own and it takes them first); E either way,
   as in a deck (Redline's own text key is T). Never while typing — in the
   page or in Redline's shadow root (composedPath) — or with a modifier.
   And live reload, which a deck has from shared/scripts.js: a save of this
   page (an applied edit, an agent's change) or of a stylesheet it links
   reloads it, and Redline reopens as it was. */
const PAGE_BOOT = `<script data-decks-page>/* decks studio: Redline on a page that is not a deck (tools/lib/redline.js) */
window.redlineConfig = Object.assign({ launcher: true }, window.redlineConfig);
(function () {
  var api = null;
  (window.redlineExtensions = window.redlineExtensions || []).push(function (a) { api = a; });
  var MODES = { e: 'text', c: 'comment', k: 'sketch' };
  addEventListener('keydown', function (e) {
    var mode = MODES[String(e.key || '').toLowerCase()];
    if (!mode || !api || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    var t = (e.composedPath && e.composedPath()[0]) || e.target;
    if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName || ''))) return;
    if (mode !== 'text' && api.isOpen && api.isOpen()) return;
    e.preventDefault();
    api.setMode(mode);
  });
  // Live reload, as a deck has from shared/scripts.js: this page or a stylesheet it links.
  if (typeof EventSource === 'undefined') return;
  var names = function (rel) {
    var here = decodeURIComponent(location.pathname);
    if (/\\/$/.test(here)) here += 'index.html';
    if (here === '/' + rel) return true;
    return /\\.css$/.test(rel) && [].some.call(document.querySelectorAll('link[rel~="stylesheet"][href]'), function (l) {
      try { var u = new URL(l.href); return u.origin === location.origin && decodeURIComponent(u.pathname) === '/' + rel; } catch (err) { return false; }
    });
  };
  new EventSource('/_live').onmessage = function (ev) {
    var rel = null;
    try { rel = JSON.parse(ev.data).path; } catch (err) { return; }
    if (rel && names(rel)) location.reload();
  };
})();
</script>
`;

/* The page's HTML with PAGE_BOOT before its last </body>. */
function withPageBoot(html) {
  const i = html.lastIndexOf('</body>');
  return i >= 0 ? html.slice(0, i) + PAGE_BOOT + html.slice(i) : html + PAGE_BOOT;
}

/* Load Redline and build its middleware, or return null (and why). */
async function loadRedline({ dev = false, log = () => {} } = {}) {
  const found = findRedline();
  if (!found.file) return { redline: null, why: `no Redline checkout (looked for ${found.tried.join(', ')}; set REDLINE_DIR)` };
  let rl;
  try { rl = await import(pathToFileURL(found.file).href); }
  catch (e) { return { redline: null, why: `could not load ${found.file}: ${e.message}` }; }
  // decodeEntities is exported from the build that decodes every named
  // entity and keeps the file's spelling — which decks, all &mdash; and
  // &middot;, need. An older build would refuse most deck text.
  if (typeof rl.redlineMiddleware !== 'function' || typeof rl.decodeEntities !== 'function') {
    return { redline: null, why: `${found.file} is too old (no decodeEntities); pull and build Redline` };
  }
  const ag = agentOption(require('./project').load().config, found.file);
  const handler = rl.redlineMiddleware({
    ...(ag.agent ? { agent: ag.agent } : {}),
    serverRoot: REPO,
    root: REPO,
    // Decks open it with E / C / K (shared/scripts.js); no launcher button
    // floating over the slides, as with the classic editor.
    launcher: false,
    // Redline's built-in static-html writer: the deck file from the page URL,
    // the element by its text (and its position, when the text repeats).
    directEdit: true,
    // Notes by deck, not by Reveal's #/7 hash; shared/redline.ext.js then
    // keys them per slide by the slide's id or number.
    pageKey: 'path',
    extensions: [{ url: '/shared/redline.ext.js' }],
    hooks: {
      onSourceWrite(edit, r) {
        if (dev) log(`redline edit ${r.file}:${r.line} “${edit.from.slice(0, 40)}” → “${edit.to.slice(0, 40)}”`);
        // A second write right behind Redline's: the studio's live reload
        // debounces both into one reload.
        if (!r.line || !/\.html?$/i.test(r.file)) return;
        const abs = path.resolve(REPO, r.file);
        const src = fs.readFileSync(abs, 'utf8');
        const out = clearDraft(src, r.line, edit.tag);
        if (out !== src) fs.writeFileSync(abs, out);
      },
      ...(dev ? {
        onCreate: n => log(`redline note ${n.id} (${n.type}) on ${n.page}`),
        onUpdate: n => log(`redline note ${n.id} updated`),
        onRemove: id => log(`redline note ${id} removed`),
      } : {}),
    },
  });
  return { redline: { ...handler, dir: found.dir,
    agent: ag.agent ? { label: ag.label, dir: ag.dir } : null, agentWhy: ag.why }, why: null };
}

module.exports = { loadRedline, findRedline, findAgent, agentOption, wantsOverlay, pageKind, withPageBoot, PAGE_BOOT, clearDraft, AGENT_INSTRUCTIONS, AGENT_COMMANDS };
