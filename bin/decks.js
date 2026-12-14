#!/usr/bin/env node
/* ============================================================
   decks — presentations as plain HTML on reveal.js
   ------------------------------------------------------------
     decks init                 vendor the runtime into ./shared, add decks.json and the agent skills
     decks update [--force]     bring ./shared (and the skills) up to this version
     decks new <name>           a new deck at <name>/index.html, from the project's template
     decks studio [deck]        local server: live reload, Redline review, + Slide, Settings
     decks pdf <deck>           the hand-over PDF (--notes: the speaker's copy)
     decks package <deck>       one offline folder for the room, plus its PDF
     decks shoot <deck>         screenshots, both surfaces, into <deck>/screenshots/
     decks present <deck>       a frameless window to share in Teams / Zoom / Meet (--window: a browser window)
     decks viewer [install]     the frameless viewer: where it comes from, or fetch it for this machine
     decks check [--visual]     everything that fails silently: the fold, links, themes, …
     decks library              the slide library: every partial as a browsable deck
     decks report <file>        a print report (HTML) to an A4 PDF

   THE RUNTIME IS VENDORED, NOT INSTALLED. A deck links ../shared/ — the
   stylesheet, the runtime, reveal.js, fonts, themes — so it opens from
   disk, packs into an offline folder and goes to a client as a PDF, none
   of which has node_modules. `init` copies the package's shared/ into the
   project; `update` refreshes it. shared/.decks-manifest.json records
   which files the tool owns and their hashes, so an update replaces
   exactly those, keeps any you edited (unless --force), and never touches
   what the project added: its own themes, assets, shared/theme.css and
   shared/project.css.
   ============================================================ */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const PKG = path.resolve(__dirname, '..');
const VERSION = require(path.join(PKG, 'package.json')).version;
const MANIFEST = '.decks-manifest.json';
/* Owned by the project, written once by init and never by update. */
const PROJECT_OWNED = new Set(['shared/theme.css', 'shared/project.css']);
const SKILLS = ['new-theme', 'new-presentation', 'add-slide', 'apply-review'];

const argv = process.argv.slice(2);
const cmd = argv[0];
const rest = argv.slice(1);
const flag = n => rest.includes('--' + n);

const TOOLS = {
  studio: 'studio.js', pdf: 'export-pdf.js', package: 'package-deck.js', shoot: 'shoot.js',
  present: 'present.js', check: 'check.js', library: 'build-slide-library.js', report: 'export-report.js',
};

function help() {
  const src = fs.readFileSync(__filename, 'utf8');
  console.log(`decks ${VERSION}\n`);
  console.log(src.slice(src.indexOf('     decks init'), src.indexOf('\n\n   THE RUNTIME')).replace(/^ {5}/gm, '  '));
  console.log('\nEvery command works on the project: the nearest folder up holding decks.json.');
}

// ---- files and hashes --------------------------------------------------------
const TEXT = /\.(js|css|html?|md|svg|json|txt)$/i;
/* Line endings do not count: a Windows checkout with autocrlf is not an edit. */
function hashFile(abs) {
  let buf = fs.readFileSync(abs);
  if (TEXT.test(abs)) buf = Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'));
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
}
function walk(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, base, out);
    else out.push(path.relative(base, abs).split(path.sep).join('/'));
  }
  return out;
}
/* What the package ships into a project: rel path in the project -> abs path in the package. */
function shipped() {
  const files = new Map();
  for (const rel of walk(path.join(PKG, 'shared'))) {
    const p = 'shared/' + rel;
    if (p === 'shared/' + MANIFEST || PROJECT_OWNED.has(p)) continue;
    files.set(p, path.join(PKG, 'shared', rel));
  }
  for (const name of SKILLS) {
    const dir = path.join(PKG, 'skills', name);
    if (!fs.existsSync(dir)) continue;
    for (const rel of walk(dir)) files.set(`.claude/skills/${name}/${rel}`, path.join(dir, rel));
  }
  return files;
}
function readManifest(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'shared', MANIFEST), 'utf8')); } catch (e) { return null; }
}
function writeManifest(root, files) {
  const sorted = Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(path.join(root, 'shared', MANIFEST), JSON.stringify({
    tool: '@umage.ai/decks', version: VERSION,
    note: 'Files decks owns in this project, with their hashes. `decks update` replaces these and nothing else.',
    files: sorted,
  }, null, 2) + '\n');
}
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };

const AGENT_SECTION = `## Presentations (decks)

The decks in this project are built with [decks](https://github.com/umage-ai/decks)
(\`@umage.ai/decks\`): plain HTML on reveal.js with a vendored design system.

- **Read \`shared/docs/DECKS.md\` before working on a deck** — the design
  system, the 720px fold, themes, formats, the studio, checking and exporting.
- **Before adding a slide**, \`shared/docs/slides/README.md\` maps intent to a
  partial. Skills: \`new-theme\` (a theme and template from your brand),
  \`new-presentation\`, \`add-slide\`, \`apply-review\`.
- **Work through the studio**: \`npx decks studio <deck> --open\` (live reload,
  Redline review notes in \`.redline/\`). Check with \`npx decks check\` and look
  with \`npx decks shoot <deck> --theme both\`.
- **\`shared/\` belongs to the tool** (\`npx decks update\` replaces it): never
  edit it for one deck. This project's own themes go in \`shared/themes/<name>/\`,
  its own partials in a folder listed in \`decks.json\` "partials".

Write this project's facts below — the people (names, roles, portraits),
contact details, which theme is for what — so slides never invent them.
`;

// ---- init ------------------------------------------------------------------------
function init() {
  const root = path.resolve(rest.find(a => !a.startsWith('--')) || '.');
  if (fs.existsSync(path.join(root, 'shared', 'scripts.js'))) {
    console.error(`${path.join(root, 'shared')} already holds a runtime. To bring it up to ${VERSION}: decks update`);
    process.exit(1);
  }
  const files = {};
  for (const [rel, abs] of shipped()) {
    const dest = path.join(root, rel);
    if (rel.startsWith('.claude/') && fs.existsSync(dest)) { console.log(`  kept  ${rel} (yours)`); continue; }
    copy(abs, dest);
    files[rel] = hashFile(dest);
  }
  for (const own of PROJECT_OWNED) copy(path.join(PKG, own), path.join(root, own));
  writeManifest(root, files);
  const cfg = path.join(root, 'decks.json');
  if (!fs.existsSync(cfg)) fs.writeFileSync(cfg, JSON.stringify({ ignore: ['shared/'] }, null, 2) + '\n');
  // Redline's own skill and AGENTS.md section (its init knows every harness).
  if (!flag('no-redline')) {
    try {
      const cli = path.join(path.dirname(require.resolve('@umage.ai/redline/package.json', { paths: [PKG] })), 'dist', 'cli.js');
      require('child_process').execFileSync(process.execPath, [cli, 'init', root, '--here', '--agents=claude'], { stdio: 'ignore' });
    } catch (e) { console.warn('  (could not run redline init — `npx @umage.ai/redline init` installs its skill)'); }
  }
  // Point the project's agent instructions at the guide, once: AGENTS.md when
  // there is one, CLAUDE.md unless it already imports AGENTS.md.
  const readIf = name => { const f = path.join(root, name); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };
  const agents = readIf('AGENTS.md'), claude = readIf('CLAUDE.md');
  const targets = [];
  if (agents !== null) targets.push(['AGENTS.md', agents]);
  if (claude !== null ? !/^@AGENTS\.md\s*$/m.test(claude) : agents === null) targets.push(['CLAUDE.md', claude]);
  for (const [name, have] of targets) {
    if (have && have.includes('shared/docs/DECKS.md')) continue;
    fs.writeFileSync(path.join(root, name), (have ? have.replace(/\s*$/, '\n\n') : '') + AGENT_SECTION);
  }
  const gi = path.join(root, '.gitignore');
  const want = ['node_modules/', 'screenshots/', 'package/', '.redline/'];
  const have = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
  // "node_modules", "/node_modules/" and "node_modules/" all already cover it.
  const bare = s => s.trim().replace(/^\/+|\/+$/g, '');
  const lines = new Set(have.split(/\r?\n/).map(bare));
  const add = want.filter(w => !lines.has(bare(w)));
  if (add.length) fs.appendFileSync(gi, (have && !have.endsWith('\n') ? '\n' : '') + '# decks: dependencies, screenshots, packages, review notes\n' + add.join('\n') + '\n');
  /* Run through `npx @umage.ai/decks init` with nothing installed, the next
     `npx decks …` would fetch the unrelated npm package called "decks". */
  let installed = false;
  try { require.resolve('@umage.ai/decks/package.json', { paths: [root] }); installed = true; } catch (e) { /* not in this project */ }
  console.log(`decks ${VERSION} — runtime in ${path.relative(process.cwd(), path.join(root, 'shared')) || 'shared'}/, ${Object.keys(files).length} files.
  shared/theme.css   your default theme (themes/default to start; copy it to make your own)
  shared/project.css your own slide styles: new layouts go here, never in styles.css
  decks.json         project settings (all optional)
  .claude/skills/    ${SKILLS.join(', ')} — for Claude Code; other agents can read them too

Next:${installed ? '' : `
  npm i -D @umage.ai/decks       not installed in this project yet: npx decks needs it (npm init -y first if there is no package.json)`}
  npx decks new my-first-deck
  npx decks studio my-first-deck --open
  ask your agent to "make a theme from our website" (the new-theme skill)`);
}

// ---- update ----------------------------------------------------------------------
function update() {
  const root = require(path.join(PKG, 'tools', 'lib', 'project')).load().root;
  if (!fs.existsSync(path.join(root, 'shared', 'scripts.js'))) {
    console.error(`No runtime in ${root}/shared — run decks init there first.`);
    process.exit(1);
  }
  const dry = flag('dry-run'), force = flag('force');
  const old = readManifest(root);
  const before = (old && old.files) || {};
  if (!old) console.log('No manifest yet (a runtime copied by hand): files that differ from this version count as yours.\n');
  const next = {}, report = { added: [], updated: [], kept: [], same: 0, removed: [] };
  const ship = shipped();
  for (const [rel, abs] of ship) {
    const dest = path.join(root, rel);
    const want = hashFile(abs);
    if (!fs.existsSync(dest)) {
      if (!dry) copy(abs, dest);
      report.added.push(rel);
      next[rel] = want;
      continue;
    }
    const have = hashFile(dest);
    if (have === want) { report.same++; next[rel] = want; continue; }
    const untouched = before[rel] && before[rel] === have;
    if (untouched || force) {
      if (!dry) copy(abs, dest);
      report.updated.push(rel + (untouched ? '' : '  (your edit replaced: --force)'));
      next[rel] = want;
    } else {
      report.kept.push(rel);
      if (before[rel]) next[rel] = before[rel];   // still ours; still edited
    }
  }
  // Gone from this version: removed if nobody changed them since.
  for (const [rel, h] of Object.entries(before)) {
    if (ship.has(rel)) continue;
    const dest = path.join(root, rel);
    if (fs.existsSync(dest) && hashFile(dest) === h) { if (!dry) fs.rmSync(dest); report.removed.push(rel); }
  }
  if (!dry) writeManifest(root, next);
  // A project from before project.css: styles.css now imports it, so give it one.
  for (const own of PROJECT_OWNED) {
    if (!fs.existsSync(path.join(root, own))) { if (!dry) copy(path.join(PKG, own), path.join(root, own)); report.added.push(own + ' (yours from now on)'); }
  }
  const list = (title, a) => a.length && console.log(`${title} (${a.length}):\n` + a.map(x => '  ' + x).join('\n'));
  list('Added', report.added);
  list('Updated', report.updated);
  list('Removed', report.removed);
  list('Kept — edited in this project, so not replaced (decks update --force replaces them)', report.kept);
  console.log(`\n${dry ? 'Dry run: nothing written. ' : ''}${report.same} unchanged · decks ${old ? old.version : '?'} → ${VERSION}`);
  if (report.updated.length || report.added.length) console.log('Look before you hand over: decks check --visual, and a PDF of a deck you know.');
}

// ---- new -------------------------------------------------------------------------
function newDeck() {
  const name = rest.find(a => !a.startsWith('--'));
  if (!name) { console.error('decks new <folder> [--title "…"] [--light]'); process.exit(1); }
  const project = require(path.join(PKG, 'tools', 'lib', 'project')).load();
  const rel = name.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const dest = path.join(project.root, rel, 'index.html');
  if (fs.existsSync(dest)) { console.error(`${rel}/index.html already exists.`); process.exit(1); }
  const tplFile = path.join(project.root, project.template);
  if (!fs.existsSync(tplFile)) { console.error(`No template at ${project.template} — run decks init first.`); process.exit(1); }
  let html = fs.readFileSync(tplFile, 'utf8');
  // The template is written for a deck one folder down; this one may sit deeper.
  const depth = rel.split('/').length;
  if (depth !== 1) html = html.replace(/(["'(])\.\.\//g, `$1${'../'.repeat(depth)}`);
  const ti = rest.indexOf('--title');
  const title = ti >= 0 ? rest[ti + 1] : rel.split('/').pop().replace(/[-_]+/g, ' ').replace(/^./, c => c.toUpperCase());
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>`);
  if (flag('light')) html = html.replace(/(<html\b[^>]*\sdata-theme=")dark"/, '$1light"');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, html);
  console.log(`Wrote ${path.relative(process.cwd(), dest)}\n  npx decks studio ${rel} --open`);
}

// ---- the tools -------------------------------------------------------------------
function run(script, args) {
  const child = spawn(process.execPath, [path.join(PKG, 'tools', script), ...args], { stdio: 'inherit' });
  child.on('exit', code => process.exit(code === null ? 1 : code));
}

// ---- viewer ----------------------------------------------------------------------
/* The frameless viewer's binary (tools/lib/viewer.js): normally an optional
   dependency npm has already installed; `install` fetches it into the cache. */
function viewerCmd() {
  const viewer = require(path.join(PKG, 'tools', 'lib', 'viewer.js'));
  if (rest[0] === 'install') {
    return viewer.install().catch(e => { console.error(e.message); process.exit(1); });
  }
  const found = viewer.findBinary([process.cwd()]);
  if (found.exe) console.log(`Frameless viewer (Neutralinojs ${viewer.NEUTRALINO}): ${found.exe}
  from ${found.from}`);
  else { console.log(`No frameless viewer: ${found.why}.`); process.exitCode = 1; }
}

if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') help();
else if (cmd === '--version' || cmd === '-v' || cmd === 'version') console.log(VERSION);
else if (cmd === 'init') init();
else if (cmd === 'update') update();
else if (cmd === 'new') newDeck();
else if (cmd === 'viewer') viewerCmd();
else if (TOOLS[cmd]) run(TOOLS[cmd], rest);
else { console.error(`Unknown command: ${cmd}\n`); help(); process.exit(1); }
