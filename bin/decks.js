#!/usr/bin/env node
/* ============================================================
   decks — presentations as plain HTML on reveal.js
   ------------------------------------------------------------
     decks init                 vendor the runtime into ./shared, add decks.json and the agent skills
     decks init --mode design   a design repo: themes, partials, template, brand facts — no decks of its own
     decks init --mode decks --design <git url> [--ref <branch|tag>]
                                a decks repo whose design comes from another repo
     decks update [--force]     bring ./shared (and the skills) up to this version, and the design
     decks design [contribute]  a decks repo's design: where from, what this repo changed; send it back
     decks new <name>           a new deck at <name>/index.html, from the project's template
     decks studio [deck]        local server: live reload, Redline review, + Slide, Settings
     decks pdf <deck>           the hand-over PDF (--notes: the speaker's copy)
     decks package <deck>       one offline folder for the room, plus its PDF (--zip: and package.zip)
     decks publish <deck>       package it, then run decks.json "publish" (--dry-run, --skip-package, --no-pdf, -- extra args; {zip} for the zip)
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
   what the project added: its own themes, assets, shared/theme.css,
   shared/project.css and shared/project.js (and local.css / local.js).
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PKG = path.resolve(__dirname, '..');
const VERSION = require(path.join(PKG, 'package.json')).version;
const MANIFEST = '.decks-manifest.json';
/* Owned by the project, written once by init and never by update. */
const PROJECT_OWNED = new Set(['shared/theme.css', 'shared/project.css', 'shared/local.css', 'shared/project.js', 'shared/local.js']);
const SKILLS = ['new-theme', 'new-presentation', 'add-slide', 'apply-review'];
/* A design repo makes no presentations of its own. */
const skillsFor = mode => mode === 'design' ? SKILLS.filter(s => s !== 'new-presentation') : SKILLS;
const design = require(path.join(PKG, 'tools', 'lib', 'design'));

const argv = process.argv.slice(2);
const cmd = argv[0];
const rest = argv.slice(1);
const flag = n => rest.includes('--' + n);
/* --name value */
const VALUED = new Set(['--mode', '--design', '--ref', '--title', '--message']);
const opt = n => { const i = rest.indexOf('--' + n); return i >= 0 && rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[i + 1] : null; };
/* The positional arguments: not flags, not a flag's value. */
const positional = () => rest.filter((a, i) => !a.startsWith('--') && !VALUED.has(rest[i - 1]));

const TOOLS = {
  studio: 'studio.js', pdf: 'export-pdf.js', package: 'package-deck.js', publish: 'publish-deck.js', shoot: 'shoot.js',
  present: 'present.js', check: 'check.js', library: 'build-slide-library.js', report: 'export-report.js',
};

function help() {
  const src = fs.readFileSync(__filename, 'utf8');
  console.log(`decks ${VERSION}\n`);
  console.log(src.slice(src.indexOf('     decks init'), src.indexOf('\n\n   THE RUNTIME')).replace(/^ {5}/gm, '  '));
  console.log('\nEvery command works on the project: the nearest folder up holding decks.json.');
}

// ---- files and hashes --------------------------------------------------------
const { hashFile, walk, copy } = require(path.join(PKG, 'tools', 'lib', 'files'));
/* What the package ships into a project: rel path in the project -> abs path in the package. */
function shipped(mode = 'hybrid') {
  const files = new Map();
  for (const rel of walk(path.join(PKG, 'shared'))) {
    const p = 'shared/' + rel;
    if (p === 'shared/' + MANIFEST || PROJECT_OWNED.has(p)) continue;
    files.set(p, path.join(PKG, 'shared', rel));
  }
  for (const name of skillsFor(mode)) {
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

const DESIGN_SECTION = `## Presentations (decks): this repo is a design

This repo is a **design** for [decks](https://github.com/umage-ai/decks)
(\`@umage.ai/decks\`, \`decks.json\` "mode": "design"): themes in
\`shared/themes/\`, the default pick in \`shared/theme.css\`, slide CSS in
\`shared/project.css\` (and runtime in \`shared/project.js\`), partials and template where \`decks.json\` says, and
the brand facts in \`brand/BRAND.md\` (the new-theme skill builds all of it). Presentations that use it live in other
repos ("mode": "decks") and take it with \`npx decks update\`; they send
additions back as pull requests here.

- **Read \`shared/docs/DECKS.md\`** — the design system, themes, the fold.
- Decks here are showcases: they show the design, they are not the content.
- Every theme on both surfaces (T); \`npx decks check\` before merging, since
  every decks repo gets what lands here.
- **\`brand/BRAND.md\`** holds the facts every deck needs — the people (names,
  roles, portraits), contact details, which theme is for what — so slides
  never invent them.
`;

const decksSection = git => `## Presentations (decks)

The decks in this project are built with [decks](https://github.com/umage-ai/decks)
(\`@umage.ai/decks\`): plain HTML on reveal.js with a vendored design system.
**The design comes from another repo**, ${git} (\`decks.json\` "design"),
copied in by \`npx decks update\`.

- **Read \`shared/docs/DECKS.md\` before working on a deck**, and **\`brand/BRAND.md\`**
  (from the design) for the facts: people, contact details, which theme is
  for what. Slides never invent them.
- **Before adding a slide**, \`shared/docs/slides/README.md\` maps intent to a
  partial. Skills: \`new-presentation\`, \`add-slide\`, \`apply-review\`, \`new-theme\`.
- **Extending the design** (unless \`decks.json\` "extend" is false): a new
  slide's CSS goes in \`shared/local.css\` (not project.css, which is the
  design's), its runtime in \`shared/local.js\` (not project.js), a new partial in one of the design's partial folders, a new
  theme in \`shared/themes/<name>/\`. \`npx decks design contribute\` sends
  them back to the design as a pull request; \`npx decks design\` shows what
  is waiting.
- **Work through the studio**: \`npx decks studio <deck> --open\`. Check with
  \`npx decks check\` and look with \`npx decks shoot <deck> --theme both\`.
- **The rest of \`shared/\` belongs to the tool and the design** (\`npx decks
  update\` replaces it).
`;

// ---- init ------------------------------------------------------------------------
function init() {
  const root = path.resolve(positional()[0] || '.');
  const mode = opt('mode') || (opt('design') ? 'decks' : 'hybrid');
  if (!['hybrid', 'design', 'decks'].includes(mode)) { console.error('--mode is hybrid (the default), design or decks'); process.exit(1); }
  if (mode === 'decks' && !opt('design')) { console.error('A decks repo needs its design: decks init --mode decks --design <git url> [--ref <branch|tag>]'); process.exit(1); }
  if (fs.existsSync(path.join(root, 'shared', 'scripts.js'))) {
    console.error(`${path.join(root, 'shared')} already holds a runtime. To bring it up to ${VERSION}: decks update`);
    process.exit(1);
  }
  const files = {};
  for (const [rel, abs] of shipped(mode)) {
    const dest = path.join(root, rel);
    if (rel.startsWith('.claude/') && fs.existsSync(dest)) { console.log(`  kept  ${rel} (yours)`); continue; }
    copy(abs, dest);
    files[rel] = hashFile(dest);
  }
  for (const own of PROJECT_OWNED) copy(path.join(PKG, own), path.join(root, own));
  writeManifest(root, files);
  const cfg = path.join(root, 'decks.json');
  if (!fs.existsSync(cfg)) {
    const src = opt('ref') ? { git: opt('design'), ref: opt('ref') } : opt('design');
    const conf = mode === 'decks' ? { mode, design: src, ignore: ['shared/'] } : mode === 'design' ? { mode, ignore: ['shared/'] } : { ignore: ['shared/'] };
    fs.writeFileSync(cfg, JSON.stringify(conf, null, 2) + '\n');
  } else if (mode !== 'hybrid') {
    console.warn(`  decks.json was already there: set "mode": "${mode}"${mode === 'decks' ? ` and "design": "${opt('design')}"` : ''} in it yourself.`);
  }
  if (mode === 'design' && !fs.existsSync(path.join(root, 'brand', 'BRAND.md')) && !fs.existsSync(path.join(root, 'BRAND.md'))) {
    fs.mkdirSync(path.join(root, 'brand'), { recursive: true });
    fs.writeFileSync(path.join(root, 'brand', 'BRAND.md'), '# The brand\n\nThe facts every deck needs, so slides never invent them. Every decks repo\nthat uses this design gets this file.\n\n## People\n\n<!-- name, role, portrait (path), contact -->\n\n## Contact\n\n<!-- address, web, email -->\n\n## Themes\n\n<!-- which theme is for what -->\n');
  }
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
    const section = mode === 'design' ? DESIGN_SECTION : mode === 'decks' ? decksSection(opt('design')) : AGENT_SECTION;
    fs.writeFileSync(path.join(root, name), (have ? have.replace(/\s*$/, '\n\n') : '') + section);
  }
  ensureGitignore(root, mode);
  /* Run through `npx @umage.ai/decks init` with nothing installed, the next
     `npx decks …` would fetch the unrelated npm package called "decks". */
  let designNote = '';
  if (mode === 'decks') {
    try {
      const r = design.sync(root, JSON.parse(fs.readFileSync(cfg, 'utf8')));
      designNote = `\n  the design: ${r.added.length} files from ${r.designs.map(d => `${d.git} (${d.ref} ${d.commit.slice(0, 7)})`).join(', ')}`;
      r.warnings.forEach(w => console.warn('  ' + w));
    } catch (e) { console.warn(`  ⚠ the design: ${e.message}\n    Fix it, then: npx decks update`); }
  }
  let installed = false;
  try { require.resolve('@umage.ai/decks/package.json', { paths: [root] }); installed = true; } catch (e) { /* not in this project */ }
  console.log(`decks ${VERSION} — ${mode === 'hybrid' ? '' : `a ${mode} repo, `}runtime in ${path.relative(process.cwd(), path.join(root, 'shared')) || 'shared'}/, ${Object.keys(files).length} files.${designNote}
${mode === 'decks' ? `  shared/local.css   this repo's additions to the design: new layouts go here (runtime: shared/local.js)
  brand/BRAND.md     the design's facts (people, contact), from the design` : `  shared/theme.css   your default theme (themes/default to start; copy it to make your own)
  shared/project.css your own slide styles: new layouts go here, never in styles.css
  shared/project.js  your own slide runtime, if a layout needs one (decks.ready, decks.slide)${mode === 'design' ? '\n  brand/BRAND.md     the facts every deck needs: people, contact, which theme is for what' : ''}`}
  decks.json         project settings (all optional)
  .claude/skills/    ${skillsFor(mode).join(', ')} — for Claude Code; other agents can read them too

Next:${installed ? '' : `
  npm i -D @umage.ai/decks       not installed in this project yet: npx decks needs it (npm init -y first if there is no package.json)`}
${mode === 'design' ? `  ask your agent to "make a theme from our website" (the new-theme skill), and fill in brand/BRAND.md
  npx decks new showcase           a deck that shows the design off
  push this repo; a decks repo then uses it: npx decks init --mode decks --design <this repo's git url>` : `  npx decks new my-first-deck
  npx decks studio my-first-deck --open${mode === 'hybrid' ? '\n  ask your agent to "make a theme from our website" (the new-theme skill)' : ''}`}`);
}

// ---- update ----------------------------------------------------------------------
/* What the tools write that is never committed. init adds all of it. update adds only
   package.zip (new in 0.3), and only where package/ is already ignored: a line someone
   took out on purpose stays out. Returns the lines it added. */
function ensureGitignore(root, mode, { dry = false, updating = false } = {}) {
  const gi = path.join(root, '.gitignore');
  const want = ['node_modules/', 'screenshots/', 'package/', 'package.zip', '.redline/', ...(mode === 'decks' ? ['.decks/', 'decks.local.json'] : [])];
  const have = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
  // "node_modules", "/node_modules/" and "node_modules/" all already cover it.
  const bare = s => s.trim().replace(/^\/+|\/+$/g, '');
  const lines = new Set(have.split(/\r?\n/).map(bare));
  const add = want.filter(w => !lines.has(bare(w)) && (!updating || (w === 'package.zip' && lines.has('package'))));
  if (add.length && !dry) fs.appendFileSync(gi, (have && !have.endsWith('\n') ? '\n' : '') + (updating ? '# decks: a package as a zip (decks package --zip)' : '# decks: dependencies, screenshots, packages, review notes' + (mode === 'decks' ? ', the design checkout' : '')) + '\n' + add.join('\n') + '\n');
  return add;
}

function update() {
  const project = require(path.join(PKG, 'tools', 'lib', 'project')).load();
  const root = project.root;
  if (!fs.existsSync(path.join(root, 'shared', 'scripts.js'))) {
    console.error(`No runtime in ${root}/shared — run decks init there first.`);
    process.exit(1);
  }
  const dry = flag('dry-run'), force = flag('force');
  const old = readManifest(root);
  const before = (old && old.files) || {};
  if (!old) console.log('No manifest yet (a runtime copied by hand): files that differ from this version count as yours.\n');
  const next = {}, report = { added: [], updated: [], kept: [], same: 0, removed: [] };
  const ship = shipped(project.mode);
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
  const ignored = ensureGitignore(root, project.mode, { dry, updating: true });
  if (ignored.length) report.added.push('.gitignore: ' + ignored.join(', '));
  // A project from before project.css / project.js: the runtime loads them, so give it each one.
  for (const own of PROJECT_OWNED) {
    if (!fs.existsSync(path.join(root, own))) { if (!dry) copy(path.join(PKG, own), path.join(root, own)); report.added.push(own + ' (yours from now on)'); }
  }
  const list = (title, a) => a.length && console.log(`${title} (${a.length}):\n` + a.map(x => '  ' + x).join('\n'));
  list('Added', report.added);
  list('Updated', report.updated);
  list('Removed', report.removed);
  list('Kept — edited in this project, so not replaced (decks update --force replaces them)', report.kept);
  console.log(`\n${dry ? 'Dry run: nothing written. ' : ''}${report.same} unchanged · decks ${old ? old.version : '?'} → ${VERSION}`);
  let changed = report.updated.length || report.added.length;
  if (project.mode === 'decks') changed = updateDesign(project, { dry, force }) || changed;
  if (changed) console.log('Look before you hand over: decks check --visual, and a PDF of a deck you know.');
}

/* The design layer of a decks repo (tools/lib/design.js). */
function updateDesign(project, { dry, force }) {
  let r;
  try { r = design.sync(project.root, project.config, { dry, force }); }
  catch (e) { console.error(`\n✗ the design: ${e.message}`); process.exitCode = 1; return false; }
  const list = (title, a) => a.length && console.log(`${title} (${a.length}):\n` + a.map(x => '  ' + x).join('\n'));
  console.log(`\nThe design — ${r.designs.map(d => `${d.git} @ ${d.kind === 'local' ? d.path : `${d.ref} ${d.commit.slice(0, 7)}`}`).join(', ')}`);
  r.warnings.forEach(w => console.warn('  ⚠ ' + w));
  list('Added', r.added);
  list('Updated', r.updated);
  list('Removed', r.removed);
  list('Kept — changed in this repo, so not replaced (contribute them: decks design contribute; or take the design\'s: decks update --force)', r.kept);
  list('Now in the design (contributed earlier)', r.returned);
  console.log(`${dry ? 'Dry run: nothing written. ' : ''}${r.same} unchanged`);
  return r.updated.length || r.added.length || r.removed.length;
}

// ---- design ----------------------------------------------------------------------
/* decks design [status] | contribute [--dry-run] [--no-check] [--no-pr] [--message "…"] */
function designCmd() {
  const project = require(path.join(PKG, 'tools', 'lib', 'project')).load();
  const sub = positional()[0] || 'status';
  if (project.mode !== 'decks') {
    console.log(`This is a ${project.mode} repo: its design is its own.${project.mode === 'design' ? ' Decks repos use it with: npx decks init --mode decks --design <this repo\'s git url>' : ' A decks repo names its design in decks.json "design" (see shared/docs/DECKS.md, "The design from another repo").'}`);
    return;
  }
  if (sub === 'contribute') {
    if (!project.extend) { console.error('decks.json "extend": false — this repo does not add to its design.'); process.exit(1); }
    try {
      design.contribute(project.root, project.config, { dry: flag('dry-run'), check: !flag('no-check'), pr: !flag('no-pr'), message: opt('message') });
    } catch (e) { console.error(`\n✗ ${e.message}`); process.exit(1); }
    return;
  }
  if (sub !== 'status') { console.error('decks design [status] | contribute [--dry-run] [--no-check] [--no-pr] [--message "…"]'); process.exit(1); }
  const m = design.readManifest(project.root);
  const ds = design.designsOf(project.root, project.config);
  for (const d of ds) {
    const got = m && m.designs && m.designs[d.index];
    console.log(`${d.primary ? 'design ' : '  also '} ${d.git}  ${d.ref ? `(${d.ref})` : '(its default branch)'}${got ? `  — at ${got.commit.slice(0, 7)}` : '  — not fetched yet: decks update'}${d.path ? `\n         local folder: ${d.path}` : ''}`);
  }
  const ext = design.extensions(project.root, project.config);
  if (!ext.length) { console.log('\nNo changes to the design in this repo.'); return; }
  const label = { css: 'rules ', new: 'new   ', edited: 'edited' };
  console.log(`\nThis repo's changes to its design${project.extend ? '' : ' (decks.json "extend": false — these should not be here)'}:`);
  for (const x of ext) console.log(`  ${label[x.kind]}  ${x.rel}${ds.length > 1 ? `  → ${ds[x.design].git}` : ''}${x.sent ? '  (sent; waiting for the design)' : ''}`);
  if (ext.some(x => !x.sent)) console.log('\nSend them back: npx decks design contribute   (--dry-run to see first)');
}

// ---- new -------------------------------------------------------------------------
function newDeck() {
  const name = positional()[0];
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
else if (cmd === 'design') designCmd();
else if (cmd === 'new') newDeck();
else if (cmd === 'viewer') viewerCmd();
else if (TOOLS[cmd]) run(TOOLS[cmd], rest);
else { console.error(`Unknown command: ${cmd}\n`); help(); process.exit(1); }
