/* ============================================================
   The project: where the decks live, and what decks.json says
   ------------------------------------------------------------
   Every tool works on a PROJECT — a folder holding decks and the vendored
   runtime in shared/ — not on the folder the tool happens to sit in. The
   project is, first match:

     1. DECKS_ROOT, when set;
     2. the nearest folder up from the working directory holding decks.json;
     3. the nearest folder up holding shared/scripts.js (a project that
        predates decks.json);
     4. the folder above tools/, when it is a project and not an installed
        package (the tool's own repo, while working on the tool);
     5. the working directory.

   decks.json — every key optional:

     {
       "partials": ["brand/slides"],     extra slide-partial folders, after shared/slides
       "template": "brand/template.html",the deck a new one starts from (default shared/template.html)
       "checks":   "tools/checks.js",    the project's own checks for `decks check`
       "private":  ["acme"],             names that must never appear in shared/slides
       "ignore":   ["shared/", "tools/"] hidden from the studio's front page and the switcher
       "agent":    "codex"               the agent toolbar's CLI, or its options; false = off
       "publish":  "rsync -a {package}/ …" what `decks publish` runs after packaging (tools/publish-deck.js)
       "mode":     "decks"               hybrid (default) | design | decks — lib/design.js
       "design":   "https://…/brand.git" where a decks repo's design comes from (lib/design.js)
       "extend":   false                 a decks repo may not add to its design
     }

   In a decks repo the design's partial folders and template come from
   shared/.design-manifest.json (written by `decks update`), after the
   repo's own.

   `ignore` also reads the older switcher-ignore.json, which the deck
   switcher writes to (its *hide*), so either works.

   The runtime folder is always shared/: every deck links ../shared/, and
   the packager and the checks know that path. Not configurable on purpose.
   ============================================================ */

const fs = require('fs');
const path = require('path');
const design = require('./design');

const RUNTIME = 'shared';
const TOOL_DIR = path.resolve(__dirname, '..');   // tools/

function findRoot(start = process.cwd()) {
  if (process.env.DECKS_ROOT) return path.resolve(process.env.DECKS_ROOT);
  const up = test => {
    for (let d = path.resolve(start); ; d = path.dirname(d)) {
      if (test(d)) return d;
      if (path.dirname(d) === d) return null;
    }
  };
  const inPackage = d => d.split(path.sep).includes('node_modules');
  const found = up(d => fs.existsSync(path.join(d, 'decks.json')))
    || up(d => !inPackage(d) && fs.existsSync(path.join(d, RUNTIME, 'scripts.js')));
  if (found) return found;
  const host = path.dirname(TOOL_DIR);
  if (!inPackage(host) && fs.existsSync(path.join(host, RUNTIME, 'scripts.js'))) return host;
  return path.resolve(start);
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}

function load(start) {
  const root = findRoot(start);
  const config = readJson(path.join(root, 'decks.json'), {});
  const mode = design.modeOf(config);
  const manifest = mode === 'decks' ? design.readManifest(root) : null;
  const rel = p => p.replace(/\\/g, '/').replace(/^\.?\/+|\/+$/g, '');
  const extra = [...(Array.isArray(config.partials) ? config.partials : []), ...((manifest && manifest.partials) || [])].map(rel);
  const partials = [...new Set([`${RUNTIME}/slides`, ...extra])];
  const ignoreFile = path.join(root, 'switcher-ignore.json');
  const ignore = [...new Set([...(Array.isArray(config.ignore) ? config.ignore : []), ...readJson(ignoreFile, [])])]
    .filter(x => typeof x === 'string');
  return {
    root,
    config,
    mode,
    extend: config.extend !== false,
    runtime: RUNTIME,
    runtimeDir: path.join(root, RUNTIME),
    toolDir: TOOL_DIR,
    /* Slide-partial folders, project-relative, the runtime's first. */
    partials,
    template: rel(config.template || (manifest && manifest.template) || `${RUNTIME}/template.html`),
    checks: config.checks ? rel(config.checks) : null,
    ignore,
    ignoreFile,
    isIgnored: r => ignore.some(p => p.endsWith('/') ? r.startsWith(p) : r === p),
    abs: (...p) => path.join(root, ...p),
  };
}

module.exports = { load, findRoot, RUNTIME };
