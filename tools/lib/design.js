/* ============================================================
   The design, from another repo
   ------------------------------------------------------------
   A project is in one of three modes (decks.json "mode"):

     hybrid  the design and the decks in one repo (the default, and every
             project before modes);
     design  only the design: themes, partials, template, project.css,
             brand/BRAND.md; the decks that use it live in other repos;
     decks   only the decks: the design comes from one or more git repos
             named in decks.json "design".

   In a decks repo, `decks update` keeps a git checkout of each design in
   .decks/design/<name>/ (gitignored) and copies the design's files into the
   project, at the same paths they have in the design — vendored, like the
   runtime, so a deck still opens from disk and packs offline.
   shared/.design-manifest.json records which files came from which design,
   their hashes and the design commit.

   The repo may EXTEND its design (unless decks.json "extend": false):
     · CSS in shared/local.css (styles.css imports it after project.css);
     · runtime in shared/local.js (scripts.js loads it after project.js);
     · new files where the design keeps its files — a new theme in
       shared/themes/<name>/, a new partial in a partials folder;
     · edits to the design's own files.
   `decks design contribute` sends these back: a branch in the design's
   checkout, pushed, and a pull request on GitHub. Once the design has
   them, the next `decks update` takes the design's copies.

   decks.json "design" — a git URL, { "git": url, "ref": branch|tag|commit },
   or a list of those. The first is the PRIMARY: it gives everything. The
   others give themes, partials and their "exports" only, so two designs
   never fight over the default theme, project.css or the template. The
   same file from two designs is an error, not a silent winner.

   "ref" is how a repo follows its design: a branch (the default: the
   design's default branch) takes the latest on every update; a tag stays
   put until someone changes it.

   The local override — someone working on the design and the decks at
   once — points a design at a folder instead of the checkout:
   DECKS_DESIGN=../brand (the primary) or decks.local.json (gitignored):
   { "design": { "<git url>": "../brand" } }. The studio then follows that
   folder live.
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { hashFile, walk, copy, readJson } = require('./files');

const PKG = path.resolve(__dirname, '..', '..');
const MANIFEST = 'shared/.design-manifest.json';
const LOCAL_CSS = 'shared/local.css';
const LOCAL_JS = 'shared/local.js';
/* A decks repo's additions, and the design file each one joins when it is contributed. */
const LOCALS = [
  { rel: LOCAL_CSS, into: 'shared/project.css', kind: 'css' },
  { rel: LOCAL_JS, into: 'shared/project.js', kind: 'js' },
];
const CHECKOUTS = '.decks/design';
/* brand/BRAND.md is where the new-theme skill keeps the facts; BRAND.md at the root works too. */
const PRIMARY_ONLY = ['shared/theme.css', 'shared/project.css', 'shared/project.js', 'brand/BRAND.md', 'BRAND.md'];

/* ---------------------------------------------------------------- config */

function modeOf(config) {
  if (config.mode === 'design' || config.mode === 'decks' || config.mode === 'hybrid') return config.mode;
  return config.design ? 'decks' : 'hybrid';
}

/* A short, stable folder name for a design: the repo's name. */
function nameOf(git) {
  const base = String(git).replace(/[\\/]+$/, '').replace(/\.git$/, '').split(/[\\/:]/).pop() || 'design';
  return base.replace(/[^\w.-]+/g, '-');
}

/* decks.json "design" as a list of { git, ref, name, primary, path? }. */
function designsOf(root, config) {
  const raw = config.design;
  const list = (Array.isArray(raw) ? raw : raw ? [raw] : [])
    .map(d => typeof d === 'string' ? { git: d } : d)
    .filter(d => d && typeof d.git === 'string' && d.git);
  const local = readJson(path.join(root, 'decks.local.json'), {});
  const overrides = (local && typeof local.design === 'object' && local.design) || {};
  const seen = new Set();
  return list.map((d, i) => {
    let name = nameOf(d.git);
    while (seen.has(name)) name += '-' + i;
    seen.add(name);
    let p = overrides[d.git] || (i === 0 && process.env.DECKS_DESIGN) || null;
    if (p) p = path.resolve(root, p);
    return { git: d.git, ref: typeof d.ref === 'string' && d.ref ? d.ref : null, name, primary: i === 0, path: p, index: i };
  });
}

function readManifest(root) { return readJson(path.join(root, MANIFEST), null); }
function writeManifest(root, m) {
  const files = Object.fromEntries(Object.entries(m.files || {}).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(path.join(root, MANIFEST), JSON.stringify({
    note: 'Files that come from this project\'s design repos (decks.json "design"), with their hashes and the commit they came from. `decks update` replaces these; `decks design contribute` sends changes back.',
    designs: m.designs, partials: m.partials, template: m.template || null,
    files, contributed: m.contributed || {},
  }, null, 2) + '\n');
}

/* ---------------------------------------------------------------- git */

function git(cwd, args, opts = {}) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();
}
const tryGit = (cwd, args) => { try { return git(cwd, args); } catch (e) { return null; } };

function checkoutDir(root, d) { return path.join(root, CHECKOUTS, d.name); }

/* The commit `ref` names, after a fetch: a branch on origin, a tag, or a commit. */
function resolveRef(dir, ref) {
  if (!ref) {
    const head = tryGit(dir, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']);
    ref = head ? head.replace(/^origin\//, '') : 'main';
  }
  for (const [spec, kind] of [[`refs/remotes/origin/${ref}`, 'branch'], [`refs/tags/${ref}`, 'tag'], [ref, 'commit']]) {
    const sha = tryGit(dir, ['rev-parse', '--verify', '--quiet', `${spec}^{commit}`]);
    if (sha) return { sha, kind, ref };
  }
  return null;
}

/* The design's files on disk: the override folder, or the checkout brought to `ref`.
   Returns { dir, commit, ref, kind, offline? } or throws with a message to show. */
function fetchDesign(root, d, { fetch = true } = {}) {
  if (d.path) {
    if (!fs.existsSync(d.path)) throw new Error(`${d.git}: the local folder ${d.path} does not exist (DECKS_DESIGN / decks.local.json)`);
    const head = tryGit(d.path, ['rev-parse', 'HEAD']);
    const dirty = head && tryGit(d.path, ['status', '--porcelain']);
    return { dir: d.path, commit: head ? head + (dirty ? '+local' : '') : 'local', ref: 'local folder', kind: 'local' };
  }
  const dir = checkoutDir(root, d);
  let offline = false;
  if (!fs.existsSync(path.join(dir, '.git'))) {
    if (!fetch) throw new Error(`${d.git}: not fetched yet (run decks update)`);
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    try { git(root, ['clone', '--quiet', d.git, dir]); }
    catch (e) { throw new Error(`could not clone ${d.git}: ${String(e.stderr || e.message).trim().split('\n').pop()}`); }
  } else if (fetch) {
    try { git(dir, ['fetch', '--quiet', '--tags', '--force', '--prune', 'origin']); }
    catch (e) { offline = true; }
    tryGit(dir, ['remote', 'set-head', 'origin', '--auto']);
  }
  const r = resolveRef(dir, d.ref);
  if (!r) throw new Error(`${d.git}: no branch, tag or commit "${d.ref}"`);
  if (tryGit(dir, ['status', '--porcelain'])) {
    throw new Error(`${path.relative(root, dir)} has changes of its own. It is decks' copy of the design: work on the design in its own clone (DECKS_DESIGN=../folder), or discard them (git -C ${path.relative(root, dir)} checkout -f .)`);
  }
  git(dir, ['checkout', '--quiet', '--detach', r.sha]);
  return { dir, commit: r.sha, ref: r.ref, kind: r.kind, offline };
}

/* ---------------------------------------------------------------- what a design gives */

/* The runtime's own files: never a design's to give, even though a design
   repo has them vendored like any project. */
let runtimeFiles = null;
function isRuntime(rel) {
  if (!runtimeFiles) runtimeFiles = new Set(walk(path.join(PKG, 'shared')).map(r => 'shared/' + r));
  return runtimeFiles.has(rel) && !['shared/theme.css', 'shared/project.css', 'shared/project.js', LOCAL_CSS, LOCAL_JS].includes(rel);
}

const clean = p => String(p).replace(/\\/g, '/').replace(/^\.?\/+|\/+$/g, '');

/* A design folder's files as rel path → abs path, plus the partial folders
   and template it brings. The primary gives everything; the others themes,
   partials and "exports". */
function exportsOf(dir, primary) {
  const cfg = readJson(path.join(dir, 'decks.json'), {});
  const partials = (Array.isArray(cfg.partials) ? cfg.partials : []).map(clean).filter(p => p && p !== 'shared/slides');
  const template = primary && cfg.template && clean(cfg.template) !== 'shared/template.html' ? clean(cfg.template) : null;
  const files = new Map();
  const add = rel => {
    rel = clean(rel);
    if (/(^|\/)\.[^/]*$/.test(rel) || isRuntime(rel)) return;   // dotfiles (manifests), the runtime
    const abs = path.join(dir, rel);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) files.set(rel, abs);
  };
  const addTree = rel => {
    const abs = path.join(dir, rel);
    if (!fs.existsSync(abs)) return;
    if (fs.statSync(abs).isFile()) return add(rel);
    for (const r of walk(abs)) add(`${rel}/${r}`);
  };
  addTree('shared/themes');
  partials.forEach(addTree);
  (Array.isArray(cfg.exports) ? cfg.exports : []).map(clean).filter(Boolean).forEach(addTree);
  if (primary) {
    PRIMARY_ONLY.forEach(add);
    if (template) add(template);
  }
  return { files, partials, template };
}

/* ---------------------------------------------------------------- update */

/* Bring every design into the project. Returns a report; throws on what
   needs a person (a clash between designs, a design that cannot be had). */
function sync(root, config, { dry = false, force = false, fetch = true, quiet = false } = {}) {
  const designs = designsOf(root, config);
  const before = readManifest(root) || { files: {}, contributed: {} };
  const old = before.files || {};
  const contributed = { ...(before.contributed || {}) };
  const report = { designs: [], added: [], updated: [], kept: [], removed: [], same: 0, returned: [], warnings: [] };
  if (!designs.length) return report;

  const got = designs.map(d => {
    const f = fetchDesign(root, d, { fetch });
    if (f.offline) report.warnings.push(`${d.git}: could not fetch (offline?) — using the copy from ${f.commit.slice(0, 7)}`);
    return { d, f, ex: exportsOf(f.dir, d.primary) };
  });

  // The same path from two designs is a person's call.
  const owner = new Map();
  for (const { d, ex } of got) {
    for (const rel of ex.files.keys()) {
      if (owner.has(rel)) throw new Error(`${rel} comes from two designs, ${owner.get(rel).git} and ${d.git}. Rename it in one of them.`);
      owner.set(rel, d);
    }
  }

  const stubs = new Map(['shared/theme.css', 'shared/project.css', 'shared/project.js'].map(r => [r, hashFile(path.join(PKG, r))]));
  const next = {};
  for (const { d, ex } of got) {
    for (const [rel, abs] of ex.files) {
      const dest = path.join(root, rel);
      const want = hashFile(abs);
      const entry = { hash: want, design: d.index };
      const prev = old[rel] && old[rel].hash;
      if (!fs.existsSync(dest)) {
        if (!dry) copy(abs, dest);
        report.added.push(rel); next[rel] = entry; continue;
      }
      const have = hashFile(dest);
      if (have === want) {
        report.same++; next[rel] = entry;
        if (contributed[rel]) { report.returned.push(rel); delete contributed[rel]; }
        continue;
      }
      const untouched = prev === have;
      const sentBack = contributed[rel] === have;       // contributed, not changed since: the design's copy wins
      const stub = !prev && stubs.get(rel) === have;     // init's starter theme.css / project.css / project.js
      if (untouched || sentBack || stub || force) {
        if (!dry) copy(abs, dest);
        report.updated.push(rel + (untouched || stub ? '' : sentBack ? '  (contributed; the design\'s copy now)' : '  (your edit replaced: --force)'));
        if (sentBack) { report.returned.push(rel); delete contributed[rel]; }
        next[rel] = entry;
      } else {
        report.kept.push(rel);
        next[rel] = { hash: prev || want, design: d.index, ...(prev ? {} : { conflict: true }) };
      }
    }
  }
  // Gone from the design: removed here when nobody changed them since.
  for (const [rel, e] of Object.entries(old)) {
    if (next[rel]) continue;
    const dest = path.join(root, rel);
    if (fs.existsSync(dest) && hashFile(dest) === e.hash) { if (!dry) fs.rmSync(dest); report.removed.push(rel); }
  }
  // local.css / local.js, once their body is in the design's project.css / project.js, start over.
  const primary = got[0];
  for (const L of LOCALS) {
    if (!contributed[L.rel] || !fs.existsSync(path.join(root, L.rel))) continue;
    const body = cssBody(fs.readFileSync(path.join(root, L.rel), 'utf8'));
    const theirs = primary.ex.files.get(L.into);
    const merged = theirs && body && norm(fs.readFileSync(theirs, 'utf8')).includes(norm(body));
    if (merged && hashFile(path.join(root, L.rel)) === contributed[L.rel]) {
      if (!dry) copy(path.join(PKG, L.rel), path.join(root, L.rel));
      report.returned.push(L.rel); delete contributed[L.rel];
    }
  }
  report.designs = got.map(({ d, f }) => ({ git: d.git, ref: f.ref, kind: f.kind, commit: f.commit, ...(d.path ? { path: d.path } : {}) }));
  if (!dry) writeManifest(root, {
    designs: report.designs.map(({ path: _p, ...x }) => x),
    partials: [...new Set(got.flatMap(g => g.ex.partials))],
    template: primary.ex.template,
    files: next, contributed,
  });
  return report;
}

/* ---------------------------------------------------------------- extensions */

const norm = s => s.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();
/* A stylesheet's rules (or a script's code), without its leading comment block (local.css and local.js start with one). */
function cssBody(css) {
  return norm(css.replace(/\r\n/g, '\n').replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''));
}

/* What this repo adds to or changes in its designs, for `check` and `contribute`:
   [{ rel, kind: 'new'|'edited'|'css'|'js', design: index }]. */
function extensions(root, config) {
  const m = readManifest(root);
  if (!m) return [];
  const designs = designsOf(root, config);
  const out = [];
  const files = m.files || {};
  for (const [rel, e] of Object.entries(files)) {
    const abs = path.join(root, rel);
    if (fs.existsSync(abs) && hashFile(abs) !== e.hash) out.push({ rel, kind: 'edited', design: e.design });
  }
  // New files where designs keep theirs: themes, and the partial folders.
  const homes = [['shared/themes', 0], ...(m.partials || []).map(p => [p, null])];
  const partialOwner = p => {
    for (const [rel, e] of Object.entries(files)) if (rel.startsWith(p + '/')) return e.design;
    return 0;
  };
  for (const [home, fixed] of homes) {
    for (const r of walk(path.join(root, home))) {
      const rel = `${home}/${r}`;
      if (files[rel] || isRuntime(rel) || /(^|\/)\.[^/]*$/.test(rel)) continue;
      // A new file in a theme folder goes to the design that has that theme.
      let design = fixed === null ? partialOwner(home) : 0;
      if (home === 'shared/themes') {
        const theme = `shared/themes/${r.split('/')[0]}/`;
        const sib = Object.entries(files).find(([f]) => f.startsWith(theme));
        if (sib) design = sib[1].design;
      }
      out.push({ rel, kind: 'new', design });
    }
  }
  for (const L of LOCALS) {
    const lc = path.join(root, L.rel);
    if (designs.length && fs.existsSync(lc) && cssBody(fs.readFileSync(lc, 'utf8'))) out.push({ rel: L.rel, kind: L.kind, design: 0 });
  }
  const contributed = m.contributed || {};
  return out.map(x => {
    const abs = path.join(root, x.rel);
    return { ...x, sent: !!contributed[x.rel] && fs.existsSync(abs) && hashFile(abs) === contributed[x.rel] };
  });
}

/* ---------------------------------------------------------------- contribute */

function githubRepo(url) {
  const m = /github\.com[:/]+([^/]+)\/([^/]+?)(\.git)?\/?$/.exec(url);
  return m ? `${m[1]}/${m[2]}` : null;
}
const has = cmd => { try { execFileSync(cmd, ['--version'], { stdio: 'ignore' }); return true; } catch (e) { return false; } };

/* Send this repo's extensions back to the designs they extend. */
function contribute(root, config, { dry = false, check = true, pr = true, message = null, log = console.log } = {}) {
  const designs = designsOf(root, config);
  if (!designs.length) throw new Error('This repo has no design to contribute to (decks.json "design").');
  const ext = extensions(root, config).filter(x => !x.sent);
  if (!ext.length) { log('Nothing to contribute: this repo has no changes to its design that it has not sent already.'); return []; }
  const project = path.basename(root);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const m = readManifest(root);
  const results = [];

  for (const d of designs) {
    const mine = ext.filter(x => x.design === d.index);
    if (!mine.length) continue;
    log(`\n${d.git}${d.primary ? '' : ' (themes and partials)'}:`);
    const local = x => LOCALS.find(L => L.kind === x.kind);
    for (const x of mine) log(`  ${local(x) ? (x.kind === 'css' ? 'rules ' : 'code  ') : x.kind === 'new' ? 'new   ' : 'edited'}  ${x.rel}${local(x) ? ' → ' + local(x).into : ''}`);
    if (dry) { results.push({ design: d.git, files: mine.map(x => x.rel), dry: true }); continue; }

    // Into the design: the override folder as it is, or a branch in the checkout.
    const apply = dir => {
      for (const x of mine) {
        if (local(x)) {
          const pc = path.join(dir, local(x).into);
          const body = cssBody(fs.readFileSync(path.join(root, x.rel), 'utf8'));
          const have = fs.existsSync(pc) ? fs.readFileSync(pc, 'utf8').replace(/\r\n/g, '\n') : '';
          fs.mkdirSync(path.dirname(pc), { recursive: true });
          fs.writeFileSync(pc, have.replace(/\s*$/, '\n\n') + `/* ---- from ${project} ---- */\n` + body + '\n');
        } else copy(path.join(root, x.rel), path.join(dir, x.rel));
      }
      // A partial folder the design does not list yet.
      const cfgFile = path.join(dir, 'decks.json');
      const cfg = readJson(cfgFile, {});
      const listed = new Set((cfg.partials || []).map(clean));
      const folders = [...new Set(mine.filter(x => x.kind === 'new' && !x.rel.startsWith('shared/')).map(x => (m.partials || []).find(p => x.rel.startsWith(p + '/'))).filter(Boolean))];
      const missing = folders.filter(f => !listed.has(f));
      if (missing.length) fs.writeFileSync(cfgFile, JSON.stringify({ ...cfg, partials: [...(cfg.partials || []), ...missing] }, null, 2) + '\n');
    };

    if (d.path) {
      apply(d.path);
      log(`  copied into ${d.path} (your local design folder): review and commit it there.`);
      results.push({ design: d.git, files: mine.map(x => x.rel), local: d.path });
      markSent(root, mine);
      continue;
    }

    const f = fetchDesign(root, d, { fetch: true });
    const dir = f.dir;
    const base = f.kind === 'branch' ? f.ref : resolveRef(dir, null).ref;   // a pinned tag: propose to the default branch
    const branch = `decks/${project.replace(/[^\w.-]+/g, '-')}-${stamp}`;
    const restore = () => { tryGit(dir, ['checkout', '--quiet', '-f', '--detach', f.commit]); tryGit(dir, ['branch', '-D', branch]); };
    git(dir, ['checkout', '--quiet', '-B', branch, `origin/${base}`]);
    try {
      apply(dir);
      if (check && fs.existsSync(path.join(dir, 'shared', 'scripts.js'))) {
        try {
          execFileSync(process.execPath, [path.join(PKG, 'tools', 'check.js')], { cwd: dir, env: { ...process.env, DECKS_ROOT: dir }, encoding: 'utf8', stdio: 'pipe' });
        } catch (e) {
          throw new Error(`the design's checks fail with these changes (nothing was sent; --no-check sends anyway):\n${String(e.stdout || '') + String(e.stderr || '')}`.trim());
        }
      }
      git(dir, ['add', '-A']);
      const title = message || `Design additions from ${project}`;
      const body = `From the decks repo "${project}" (decks design contribute):\n\n` + mine.map(x => `- ${local(x) ? `${x.kind === 'css' ? 'CSS rules' : 'Code'} from ${x.rel}, added to ${local(x).into}` : `${x.kind}: ${x.rel}`}`).join('\n');
      git(dir, ['commit', '--quiet', '-m', title, '-m', body]);

      const access = tryGit(dir, ['push', '--dry-run', '--quiet', 'origin', `HEAD:refs/heads/${branch}`]) !== null;
      if (!access) {
        const patch = path.join(root, '.decks', `contribute-${nameOf(d.git)}-${stamp}.patch`);
        fs.writeFileSync(patch, git(dir, ['format-patch', '-1', '--stdout']) + '\n');
        log(`  ⚠ You cannot push to ${d.git}. The change is saved as a patch instead:\n    ${path.relative(process.cwd(), patch)}\n  Send it to someone who maintains the design; they apply it with \`git am\`.`);
        results.push({ design: d.git, files: mine.map(x => x.rel), patch });
      } else {
        git(dir, ['push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`]);
        let url = null;
        const gh = githubRepo(d.git);
        if (gh && pr && has('gh')) {
          try { url = execFileSync('gh', ['pr', 'create', '--repo', gh, '--base', base, '--head', branch, '--title', title, '--body', body], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim().split('\n').pop(); }
          catch (e) { log(`  (could not open a pull request: ${String(e.stderr || e.message).trim().split('\n').pop()})`); }
        }
        if (url) log(`  pull request: ${url}`);
        else log(`  pushed branch ${branch}${gh ? ` — open a pull request: https://github.com/${gh}/compare/${base}...${branch}?expand=1` : ': open a merge request for it on the design\'s host'}`);
        results.push({ design: d.git, files: mine.map(x => x.rel), branch, pr: url });
      }
      markSent(root, mine);
    } finally {
      restore();
    }
  }
  return results;
}

/* Remember what was sent, so `update` takes the design's copy once it has it,
   and `check` stops listing it as waiting. */
function markSent(root, items) {
  const m = readManifest(root);
  if (!m) return;
  m.contributed = m.contributed || {};
  for (const x of items) m.contributed[x.rel] = hashFile(path.join(root, x.rel));
  writeManifest(root, m);
}

/* ---------------------------------------------------------------- live (studio) */

/* The designs with a local folder: the studio syncs from them as they change. */
function watchLocal(root, config, onSync) {
  const local = designsOf(root, config).filter(d => d.path && fs.existsSync(d.path));
  let timer = null;
  for (const d of local) {
    try {
      fs.watch(d.path, { recursive: true }, (_e, f) => {
        if (!f || /^(\.git|node_modules|\.decks|\.redline)([\\/]|$)/.test(f)) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          try { onSync(null, sync(root, config, { fetch: false, quiet: true })); } catch (e) { onSync(e); }
        }, 200);
      });
    } catch (e) { onSync(e); }
  }
  // Start from the folder as it is now.
  if (local.length) { try { onSync(null, sync(root, config, { fetch: false, quiet: true })); } catch (e) { onSync(e); } }
  return local;
}

module.exports = {
  MANIFEST, LOCAL_CSS, LOCAL_JS, CHECKOUTS,
  modeOf, designsOf, readManifest, sync, extensions, contribute, watchLocal, cssBody, exportsOf,
};
