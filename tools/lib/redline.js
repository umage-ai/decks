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

   Not injected into: pages that do not load shared/scripts.js (the front
   page, screenshot galleries), ?print-pdf and ?present, and headless
   Chrome — the export, shoot and check tools use a running studio, and an
   overlay in a PDF or a screenshot is a bug. `?redline` on the URL forces
   it in headless Chrome (the tests use that).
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

/* Should this page get the overlay? abs: the file about to be served. */
function wantsOverlay(req, u, abs) {
  if (req.method !== 'GET' || !/\.html?$/i.test(abs)) return false;
  const q = u.searchParams;
  if (q.has('print-pdf') || q.has('present')) return false;
  if (/HeadlessChrome/.test(String(req.headers['user-agent'] || '')) && !q.has('redline')) return false;
  try { return /shared\/scripts\.js/.test(fs.readFileSync(abs, 'utf8')); } catch (e) { return false; }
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

module.exports = { loadRedline, findRedline, findAgent, agentOption, wantsOverlay, clearDraft, AGENT_INSTRUCTIONS, AGENT_COMMANDS };
