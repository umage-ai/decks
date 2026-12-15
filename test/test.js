#!/usr/bin/env node
/* ============================================================
   decks — tests for the studio and the deck tools in Redline
   ------------------------------------------------------------
     node tools/test-editor.js              # everything (~2 min)
     node tools/test-editor.js --quick      # skip the sweep over every deck
     node tools/test-editor.js --only add,skip   # just these groups
     node tools/test-editor.js --pdf        # also run the PDF export button
     node tools/test-editor.js --keep       # leave the scratch repo behind

   The deck tools (shared/redline.ext.js, shared/redline/) write into
   index.html, .redline/ and switcher-ignore.json, so they are never tested
   against the real repo. Each run builds a SCRATCH REPO in the temp folder
   — shared/, the tools, and two fixture decks made from
   shared/template.html — starts tools/studio.js on it with Redline (from
   the checkout tools/lib/redline.js finds), and drives headless Chrome
   through every flow a person uses: the keys, the clicks, the sheet.
   Headless Chrome only gets the overlay with ?redline on the URL. Every
   group starts from a pristine fixture and fresh browser storage, so a
   failure in one does not cascade into the next.

   What is asserted is what the user would notice: the bytes in the file
   (entities kept, byte-identical round trips), the notes Redline holds,
   the slide the deck lands on, the overlay coming back after a reload.

   One group runs against the REAL repo, read-only: `align` loads every deck
   and checks that the elements scripts.js captured line up one to one with
   the start tags in its file — the property Settings and + Slide rely on.
   A change to the tokenizer or to how decks are written shows up there
   first.

   Needs Chrome or Edge (CHROME=<path>), a built Redline checkout, and the
   network (the fonts come from the CDN, as in every deck). No npm install.
   Read docs/editor/README.md before changing the tools; add a group here
   for anything they learn.
   ============================================================ */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { withChrome, evaluate, waitFor, sleep, PROJECT_SETTLED } = require('../tools/lib/chrome');
const { serveStatic } = require('../tools/lib/static');
const { findRedline } = require('../tools/lib/redline');

const REPO = path.resolve(__dirname, '..');   // the package
const CLI = path.join(REPO, 'bin', 'decks.js');
const TOOLS = path.join(REPO, 'tools');
/* The align sweep's decks: --sweep <project>, else this repo (its slide library). */
const SWEEP = path.resolve(process.argv.includes('--sweep') ? process.argv[process.argv.indexOf('--sweep') + 1] : REPO);
const argv = process.argv.slice(2);
const flag = n => argv.includes('--' + n);
const optv = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const ONLY = optv('only') ? optv('only').split(',') : null;

// ---------------------------------------------------------------- fixture
const SECTIONS = `
    <section class="slide-cover" data-transition="fade">
      <div class="cover-mark"></div>
    </section>

    <section id="intro">
      <p class="eyebrow">Fixture</p>
      <h2>Fixture heading</h2>
      <p class="subhead">First paragraph &mdash; with an entity</p>
    </section>

    <section>
      <h2>A list</h2>
      <ul class="agenda-list">
        <li>Item one</li>
        <li>Item two &rarr; next</li>
      </ul>
    </section>

    <section>
      <h2>Doomed slide</h2>
      <p>Skip me.</p>
    </section>

    <section>
      <section><h2>Stack top</h2></section>
      <section><h2>Stack below</h2></section>
    </section>

    <section class="slide-outro" data-transition="fade">
      <h2>Thanks</h2>
    </section>
`;

function copyDir(from, to, skip = () => false) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    if (skip(e.name)) continue;
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) copyDir(a, b, skip); else fs.copyFileSync(a, b);
  }
}

function buildScratch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'umage-editor-test-'));
  execFileSync(process.execPath, [CLI, 'init', dir], { stdio: 'ignore' });
  // The agent toolbar, when Redline has it, runs a stand-in that only waits
  // for input: no test ever starts a real agent CLI.
  const cfg = path.join(dir, 'decks.json');
  fs.writeFileSync(cfg, JSON.stringify({ ...JSON.parse(fs.readFileSync(cfg, 'utf8')),
    agent: { command: process.execPath, args: ['-e', 'process.stdin.resume()'], label: 'stand-in' },
    partials: ['brand/slides'] }, null, 2) + '\n');
  fs.writeFileSync(path.join(dir, 'switcher-ignore.json'), JSON.stringify(['shared/', 'tools/'], null, 2) + '\n');
  // A project partial with an image under ../shared/, for + Slide's path rewriting.
  fs.mkdirSync(path.join(dir, 'brand', 'slides'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'brand', 'slides', 'picture.html'), '<!-- A picture, for the tests. -->\n'
    + '<section>\n  <h2>A picture</h2>\n  <img class="screenshot" src="../shared/placeholders/screenshot.png" alt="">\n</section>\n');
  return dir;
}

/* depth: how many folders down the deck sits — the template is written for one. */
function fixtureHtml(title, depth = 1) {
  const tpl = fs.readFileSync(path.join(REPO, 'shared', 'template.html'), 'utf8');
  const a = tpl.indexOf('<!-- SLIDES:START -->'), b = tpl.indexOf('<!-- SLIDES:END -->');
  if (a < 0 || b < 0) throw new Error('shared/template.html lost its SLIDES markers');
  return (tpl.slice(0, a) + '<!-- SLIDES:START -->\n' + SECTIONS + '\n    ' + tpl.slice(b))
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
    .replace(/(["(])\.\.\/shared\//g, `$1${'../'.repeat(depth)}shared/`);
}

/* The entries of a zip (as tools/lib/zip.js writes it), read back without it: { name, crc, data }. */
function readZip(file) {
  const z = fs.readFileSync(file), entries = [];
  const endAt = z.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let at = z.readUInt32LE(endAt + 16);
  for (let i = 0; i < z.readUInt16LE(endAt + 10); i++) {
    const nameLen = z.readUInt16LE(at + 28), name = z.toString('utf8', at + 46, at + 46 + nameLen);
    const method = z.readUInt16LE(at + 10), crc = z.readUInt32LE(at + 16), csize = z.readUInt32LE(at + 20), off = z.readUInt32LE(at + 42);
    const start = off + 30 + z.readUInt16LE(off + 26) + z.readUInt16LE(off + 28);
    const raw = z.subarray(start, start + csize);
    entries.push({ name, crc, data: method === 8 ? require('zlib').inflateRawSync(raw) : raw });
    at += 46 + nameLen + z.readUInt16LE(at + 30) + z.readUInt16LE(at + 32);
  }
  return entries;
}

/* Opens a file:// deck in its own Chrome with the network off: what failed to load, what went
   to the network, script errors, and the state of fonts, images and the styles asked about. */
async function renderOffline(file, k) {
  const own = await serveStatic(os.tmpdir());   // withChrome wants an http page to attach to
  const res = { failed: [], remote: [], errors: [], ready: false, state: null };
  try {
    await withChrome(own.origin + '/', async c => {
      const urls = new Map();
      // Only the deck's own files count. The blank page Chrome is attached through is
      // served by `own`, and Chrome asks it for /favicon.ico whenever it likes — on
      // Linux often late enough to land in this listener, a 404 that is not the deck's.
      const ours = u => !String(u || '').startsWith(own.origin);
      c.on('Network.requestWillBeSent', p => { urls.set(p.requestId, p.request.url); if (ours(p.request.url) && !/^(file|data|blob|about|chrome-extension):/.test(p.request.url)) res.remote.push(p.request.url); });
      c.on('Network.loadingFailed', p => { if (!p.canceled && ours(urls.get(p.requestId))) res.failed.push(`${p.errorText} ${urls.get(p.requestId) || p.requestId}`); });
      c.on('Network.responseReceived', p => { if (p.response.status >= 400 && ours(p.response.url)) res.failed.push(`${p.response.status} ${p.response.url}`); });
      c.on('Runtime.exceptionThrown', p => res.errors.push((p.exceptionDetails.exception && p.exceptionDetails.exception.description) || p.exceptionDetails.text));
      c.on('Runtime.consoleAPICalled', p => { if (p.type === 'error') res.errors.push(p.args.map(a => a.value || a.description).join(' ')); });
      c.on('Log.entryAdded', p => { if (p.entry.level === 'error' && !String(p.entry.url || '').startsWith(own.origin)) res.errors.push(`${p.entry.text} ${p.entry.url || ''}`); });
      await c.send('Network.enable');
      await c.send('Runtime.enable');
      await c.send('Log.enable');
      await c.send('Page.enable');
      await c.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      await c.send('Page.navigate', { url: require('url').pathToFileURL(file).href });
      res.ready = await waitFor(c, `location.protocol === 'file:' && typeof Reveal !== 'undefined' && Reveal.isReady() && Reveal.getTotalSlides() >= ${k.slides}`, { tries: 100 });
      // shared/project.js and local.js load after Reveal is ready, so they may not have run yet:
      // wait for them the way the tools do (decks pdf / shoot / check). Without this the check
      // raced them, and lost on a slow machine (Linux CI, the first, cold deck).
      await waitFor(c, PROJECT_SETTLED, { tries: 100 });
      res.state = await evaluate(c, `(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
        const styles = {};
        for (const [sel, prop] of ${JSON.stringify(k.styles.map(([s, p]) => [s, p]))}) { const el = document.querySelector(sel); styles[sel + '|' + prop] = el ? getComputedStyle(el).getPropertyValue(prop).trim() : 'missing'; }
        const body = getComputedStyle(document.body), h = getComputedStyle(document.querySelector('.reveal'));
        return {
          url: location.href, slides: Reveal.getTotalSlides(),
          fonts: [...document.fonts].filter(f => f.status === 'loaded').length,
          badFonts: [...document.fonts].filter(f => f.status === 'error').map(f => f.family),
          badImgs: [...document.images].filter(i => !i.naturalWidth).map(i => i.getAttribute('src')),
          styles,
          // Unstyled, reveal's own body is white Times; styles.css sets the deck's face and surface.
          styled: !/Times/i.test(h.fontFamily) && getComputedStyle(document.documentElement).getPropertyValue('--default-theme').trim() !== '',
          mark: getComputedStyle(document.documentElement).getPropertyValue('--acme-mark').trim(),
          attrs: Object.fromEntries(${JSON.stringify(Object.keys(k.attrs || {}))}.map(a => [a, document.documentElement.getAttribute(a)])),
          settled: !!(window.decks && window.decks.settled),
        };
      })()`);
    }, { width: 1280, height: 720 });
  } finally { await own.close(); }
  return res;
}

// ---------------------------------------------------------------- harness
const results = [];
let current = null;
function check(cond, what, detail) {
  current.checks.push({ ok: !!cond, what, detail });
  if (!cond) current.failed = true;
  return !!cond;
}

/* The studio on the scratch repo, with Redline from `redlineDir`. */
function startStudio(dir, port, extra = [], redlineDir = null) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env };
    if (redlineDir) env.REDLINE_DIR = redlineDir;
    const child = spawn(process.execPath, [path.join(TOOLS, 'studio.js'), '--port', String(port), ...extra], { cwd: dir, env });
    let out = '';
    const timer = setTimeout(() => reject(new Error('studio did not start: ' + out)), 10000);
    child.stdout.on('data', c => {
      out += c;
      const m = /studio — (http:\/\/localhost:\d+)\//.exec(out);
      if (m) { clearTimeout(timer); resolve({ origin: m[1], output: () => out, stop: () => new Promise(r => { child.removeAllListeners('exit'); child.once('exit', r); child.kill(); }) }); }
    });
    child.stderr.on('data', c => { out += c; });
    child.on('exit', code => reject(new Error(`studio exited (${code}): ${out}`)));
  });
}

// CDP input — real key and mouse events, as a person makes them.
const KEYS = { '+': [107, 'NumpadAdd'], e: [69, 'KeyE'], c: [67, 'KeyC'], a: [65, 'KeyA'], d: [68, 'KeyD'], f: [70, 'KeyF'], n: [78, 'KeyN'], k: [75, 'KeyK'], t: [84, 'KeyT'],
  ',': [188, 'Comma'], Enter: [13, 'Enter'], Escape: [27, 'Escape'], End: [35, 'End'], ArrowRight: [39, 'ArrowRight'] };
async function key(c, k, mods = 0) {
  const [code, name] = KEYS[k];
  const text = k.length === 1 ? k : k === 'Enter' ? '\r' : undefined;
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: name, windowsVirtualKeyCode: code, text, modifiers: mods });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: name, windowsVirtualKeyCode: code, modifiers: mods });
}
const type = (c, text) => c.send('Input.insertText', { text });
const ev = (c, js) => evaluate(c, js);
/* In Redline's shadow root, where the deck tools draw: `r` is the root. */
const sr = (c, js) => ev(c, `(() => { const h = document.querySelector('redline-root'); const r = h && h.shadowRoot; if (!r) return null; return ${js}; })()`);
const srWait = (c, js, opts) => waitFor(c, `(() => { const h = document.querySelector('redline-root'); const r = h && h.shadowRoot; return !!r && !!(${js}); })()`, opts);
const ready = c => waitFor(c, `typeof Reveal !== 'undefined' && Reveal.isReady()`);
const toolsUp = c => waitFor(c, `!!window.umageRedline && !!window.umageRedlineDeck`, { tries: 100 });
const sheetUp = c => srWait(c, `r.querySelector('.umx-sheet:not([hidden]) .umx-set-body')`, { tries: 50 });
const press = (c, set, val) => sr(c, `r.querySelector('.umx-sheet [data-set="${set}"]${val !== undefined ? `[data-val="${val}"]` : ''}').click()`);
async function setInput(c, set, val) {
  await sr(c, `(() => { const i = r.querySelector('.umx-sheet [data-set="${set}"]'); i.value = ${JSON.stringify(val)}; i.dispatchEvent(new Event('change', { bubbles: true })); })()`);
}
/* Run an action that makes the deck write its file and reload, and wait for
   the NEW page — the old one is also "ready", which is the race. */
async function reloading(c, action) {
  await ev(c, `window.__old = 1`);
  await action();
  if (!await waitFor(c, `window.__old !== 1`, { tries: 100 })) throw new Error('the page never reloaded');
  await ready(c);
  await toolsUp(c);
  await sleep(600);
}
/* Elements as parsed vs the file's start tags: 0 when Settings and + Slide can find everything. */
const misses = c => ev(c, `(async () => { const m = await import('/shared/redline/source.js'); const a = m.align(await (await fetch(location.pathname, { cache: 'no-store' })).text()); return a ? a.miss : -1; })()`);

// ---------------------------------------------------------------- groups
function groups(env) {
  const { dir, origin } = env;
  // Two folders down, so the paths a pasted partial brings must be rewritten.
  const DECK = '2026/fixture-deck', OTHER = 'other-deck';
  const deckFile = path.join(dir, DECK, 'index.html');
  const read = () => fs.readFileSync(deckFile, 'utf8');
  const notes = async () => ((await (await fetch(`${origin}/__redline/notes`, { headers: { 'x-redline': '1' } })).json()).notes || []);

  function reset() {
    fs.mkdirSync(path.join(dir, DECK), { recursive: true });
    fs.mkdirSync(path.join(dir, OTHER), { recursive: true });
    fs.writeFileSync(deckFile, fixtureHtml('Fixture deck', 2));
    fs.writeFileSync(path.join(dir, OTHER, 'index.html'), fixtureHtml('Other deck'));
    fs.rmSync(path.join(dir, '.redline'), { recursive: true, force: true });
    fs.rmSync(path.join(dir, DECK, 'screenshots'), { recursive: true, force: true });
    fs.writeFileSync(path.join(dir, 'switcher-ignore.json'), JSON.stringify(['shared/', 'tools/'], null, 2) + '\n');
  }
  /* A fresh page on the fixture at slide h, the overlay opened with `k`. */
  async function open(c, h, k = 'e') {
    // Through another page first: a navigation that only changes the hash
    // keeps the old document — and the last group's overlay — alive.
    await c.send('Page.navigate', { url: `${origin}/_studio/hello` });
    await sleep(300);
    await ev(c, `try { sessionStorage.clear(); localStorage.clear(); } catch (e) {}`);
    await c.send('Page.navigate', { url: `${origin}/${DECK}/?redline#/${h}` });
    await sleep(600);
    await ready(c);
    await toolsUp(c);
    await sleep(400);
    if (k) { await key(c, k); await sleep(800); }
  }

  return {
    // Modes, no browser: a design repo, a decks repo that takes it by git,
    // extends it, contributes back and takes the merged design again.
    async design() {
      const env = { ...process.env, GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.com', DECKS_DESIGN: '' };
      const g = (cwd, ...a) => execFileSync('git', ['-c', 'core.autocrlf=false', ...a], { cwd, encoding: 'utf8', stdio: 'pipe', env }).trim();
      // stdout and stderr both: check's notes go to stderr even when it passes.
      const run = (args, cwd, extra = {}) => { const r = require('child_process').spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env: { ...env, ...extra } }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
      const p = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-design-'));
      const brand = path.join(p, 'brand'), origin = path.join(p, 'brand.git'), talks = path.join(p, 'talks');
      const has = (...f) => fs.existsSync(path.join(talks, ...f));
      const rd = (...f) => fs.readFileSync(path.join(talks, ...f), 'utf8');
      try {
        // The design repo: a theme, a partial folder, project.css rules, BRAND.md.
        check(run(['init', brand, '--mode', 'design', '--no-redline'], p).code === 0, 'init --mode design');
        check(fs.existsSync(path.join(brand, 'brand', 'BRAND.md')) && !fs.existsSync(path.join(brand, '.claude', 'skills', 'new-presentation')), 'a design repo: BRAND.md, and no new-presentation skill');
        copyDir(path.join(brand, 'shared', 'themes', 'default'), path.join(brand, 'shared', 'themes', 'acme'));
        fs.mkdirSync(path.join(brand, 'brand', 'slides'), { recursive: true });
        fs.writeFileSync(path.join(brand, 'brand', 'slides', 'hero-x.html'), '<section class="hero-x"><h2>X</h2></section>\n');
        fs.writeFileSync(path.join(brand, 'decks.json'), JSON.stringify({ mode: 'design', ignore: ['shared/'], partials: ['brand/slides'] }));
        fs.appendFileSync(path.join(brand, 'shared', 'project.css'), '.reveal .hero-x { color: var(--brand); }\n');
        g(brand, 'init', '-q', '-b', 'main'); g(brand, 'add', '-A'); g(brand, 'commit', '-qm', 'design');
        g(p, 'clone', '-q', '--bare', brand, origin);

        // The decks repo takes it.
        const i = run(['init', talks, '--mode', 'decks', '--design', origin, '--no-redline'], p);
        check(i.code === 0 && has('shared', 'themes', 'acme', 'theme.css') && has('brand', 'slides', 'hero-x.html') && has('brand', 'BRAND.md'), 'init --mode decks: the design\'s theme, partials and BRAND.md arrive', i.out.slice(-300));
        check(/hero-x/.test(rd('shared', 'project.css')), 'the design\'s project.css replaces the starter one');
        check(/\.decks\//.test(rd('.gitignore')), '.decks/ (the design checkout) is gitignored');
        check(run(['new', 'kickoff'], talks).code === 0, 'new works in a decks repo');
        const parts = require('../tools/lib/project').load(talks).partials;
        check(parts.includes('brand/slides'), 'the design\'s partial folders are the repo\'s too', parts.join(','));
        check(/All checks passed/.test(run(['check'], talks).out), 'decks check passes in a decks repo');

        // A change in the design arrives with update.
        fs.appendFileSync(path.join(brand, 'brand', 'BRAND.md'), '\nNew fact.\n');
        g(brand, 'commit', '-qam', 'fact'); g(brand, 'push', '-q', origin, 'main');
        const u = run(['update'], talks);
        check(/New fact/.test(rd('brand', 'BRAND.md')), 'update brings the design\'s change', u.out.slice(-300));

        // Extend: rules in local.css, a new partial, an edit to a design theme.
        fs.appendFileSync(path.join(talks, 'shared', 'local.css'), '.reveal .timeline { color: var(--ink); }\n');
        fs.writeFileSync(path.join(talks, 'brand', 'slides', 'timeline.html'), '<section class="timeline"><h2>T</h2></section>\n');
        fs.appendFileSync(path.join(talks, 'shared', 'themes', 'acme', 'theme.css'), '/* tweak */\n');
        const st = run(['design'], talks).out;
        check(/rules\s+shared\/local\.css/.test(st) && /new\s+brand\/slides\/timeline\.html/.test(st) && /edited\s+shared\/themes\/acme\/theme\.css/.test(st), 'decks design lists the three changes', st);
        check(/not in the design yet/.test(run(['check'], talks).out), 'check notes them as waiting');

        // Contribute: a branch on the design's remote, the checkout left clean.
        const c = run(['design', 'contribute', '--no-check'], talks);
        const branch = (/pushed branch (\S+?):/.exec(c.out) || [])[1];
        check(c.code === 0 && branch && g(origin, 'branch', '--list', branch).includes(branch), 'contribute pushes a branch to the design', c.out);
        check(/sent; waiting/.test(run(['design'], talks).out), 'then they are listed as sent');

        // The design merges it; update takes the design's copies and empties local.css.
        g(brand, 'fetch', '-q', origin, branch); g(brand, 'merge', '-q', '--ff-only', 'FETCH_HEAD'); g(brand, 'push', '-q', origin, 'main');
        check(/timeline/.test(fs.readFileSync(path.join(brand, 'shared', 'project.css'), 'utf8')) && fs.existsSync(path.join(brand, 'brand', 'slides', 'timeline.html')), 'the branch carries the rules (into project.css) and the partial');
        const u2 = run(['update'], talks);
        check(/Now in the design/.test(u2.out) && !/timeline/.test(require('../tools/lib/design').cssBody(rd('shared', 'local.css'))) && /timeline/.test(rd('shared', 'project.css')), 'after the merge, local.css starts over and the rules are in the design\'s project.css', u2.out.slice(-400));
        check(/No changes to the design/.test(run(['design'], talks).out), 'and nothing is waiting');

        // A pinned tag stays put.
        g(brand, 'tag', 'v1'); g(brand, 'push', '-q', origin, 'v1');
        fs.appendFileSync(path.join(brand, 'brand', 'BRAND.md'), '\nLater fact.\n');
        g(brand, 'commit', '-qam', 'later'); g(brand, 'push', '-q', origin, 'main');
        const cfg = JSON.parse(rd('decks.json'));
        fs.writeFileSync(path.join(talks, 'decks.json'), JSON.stringify({ ...cfg, design: { git: origin, ref: 'v1' } }));
        run(['update'], talks);
        check(!/Later fact/.test(rd('brand', 'BRAND.md')), 'a design pinned to a tag does not take later commits');

        // The local folder override.
        run(['update'], talks, { DECKS_DESIGN: brand });
        check(/Later fact/.test(rd('brand', 'BRAND.md')), 'DECKS_DESIGN takes the design from a local folder, as it is');
        run(['update'], talks);

        // No push access: a patch, not a failure.
        fs.appendFileSync(path.join(talks, 'shared', 'local.css'), '.reveal .extra { color: var(--ink); }\n');
        g(path.join(talks, '.decks', 'design', 'brand'), 'remote', 'set-url', '--push', 'origin', path.join(p, 'nowhere.git'));
        const np = run(['design', 'contribute', '--no-check'], talks);
        check(np.code === 0 && /cannot push/.test(np.out) && fs.readdirSync(path.join(talks, '.decks')).some(f => f.endsWith('.patch')), 'without push access, contribute warns and saves a patch', np.out);

        // Two designs: the same theme from both is an error; distinct themes merge.
        const client = path.join(p, 'client');
        fs.mkdirSync(path.join(client, 'shared', 'themes', 'acme'), { recursive: true });
        fs.writeFileSync(path.join(client, 'shared', 'themes', 'acme', 'theme.css'), ':root {}\n');
        fs.writeFileSync(path.join(client, 'decks.json'), '{ "mode": "design" }');
        g(client, 'init', '-q', '-b', 'main'); g(client, 'add', '-A'); g(client, 'commit', '-qm', 'c');
        fs.writeFileSync(path.join(talks, 'decks.json'), JSON.stringify({ ...cfg, design: [{ git: origin, ref: 'v1' }, client] }));
        const clash = run(['update'], talks);
        check(clash.code !== 0 && /comes from two designs/.test(clash.out), 'the same theme from two designs is an error', clash.out.slice(-300));
        fs.renameSync(path.join(client, 'shared', 'themes', 'acme'), path.join(client, 'shared', 'themes', 'clientco'));
        g(client, 'add', '-A'); g(client, 'commit', '-qm', 'rename');
        const two = run(['update'], talks);
        check(two.code === 0 && has('shared', 'themes', 'clientco', 'theme.css') && has('shared', 'themes', 'acme', 'theme.css'), 'two designs: both themes arrive', two.out.slice(-300));

        // extend: false — changes to the design fail the check.
        fs.writeFileSync(path.join(talks, 'decks.json'), JSON.stringify({ ...cfg, design: { git: origin, ref: 'v1' }, extend: false }));
        run(['update'], talks);
        const ck = run(['check'], talks);
        check(ck.code !== 0 && /"extend" is false/.test(ck.out), 'with "extend": false, local changes to the design fail the check', ck.out.slice(-300));
      } finally {
        try { fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* Windows */ }
      }
    },

    // Every mode, end to end: publish hands over package.zip, unpacked somewhere else it opens
    // from disk with the network off, and the right CSS and JS made it (the design's, the repo's own).
    async handover() {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-handover-'));
      const elsewhere = path.join(root, 'handed over æ');   // a space and a non-ASCII letter on the way
      const env = { ...process.env, DECKS_DESIGN: '', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
      const run = (args, cwd) => { const r = require('child_process').spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
      const git = (args, cwd) => execFileSync('git', args, { cwd, env, stdio: 'pipe' });
      const edit = (f, fn) => fs.writeFileSync(f, fn(fs.readFileSync(f, 'utf8')));
      const addSlides = (deck, html) => edit(path.join(deck, 'index.html'), s => s.replace('<!-- SLIDES:END -->', html + '\n    <!-- SLIDES:END -->'));
      const q = s => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
      // The publish command copies the zip it is handed to where "the host" is.
      const publishTo = (proj, dest) => edit(path.join(proj, 'decks.json'), s => JSON.stringify({ ...JSON.parse(s),
        publish: `${q(process.execPath)} -e "require('fs').copyFileSync(process.argv[1], process.argv[2])" {zip} ${q(dest)}` }, null, 2));
      const cases = [];
      try {
        // hybrid: design and decks in one repo; the repo's own slide CSS in project.css, an image of the deck's own.
        const hy = path.join(root, 'hybrid');
        run(['init', hy, '--no-redline'], root);
        run(['new', 'talks/h1', '--title', 'Hybrid'], hy);
        fs.mkdirSync(path.join(hy, 'talks/h1/assets'), { recursive: true });
        fs.copyFileSync(path.join(hy, 'shared/placeholders/screenshot.png'), path.join(hy, 'talks/h1/assets/pic.png'));
        edit(path.join(hy, 'shared/project.css'), s => s + '\n.hx-proj { --hx-proj: 11; }\n');
        edit(path.join(hy, 'shared/project.js'), s => s + "\ndecks.ready(function () { document.documentElement.setAttribute('data-hx-js', decks.print ? 'print' : 'ready'); });\n");
        addSlides(path.join(hy, 'talks/h1'), '    <section><p class="hx-proj">Project CSS</p><img src="assets/pic.png" alt=""></section>');
        cases.push({ mode: 'hybrid', proj: hy, deck: 'talks/h1', slides: 3,
          has: ['shared/project.css', 'shared/project.js', 'shared/themes/default/theme.css', 'assets/pic.png'],
          styles: [['.hx-proj', '--hx-proj', '11']], attrs: { 'data-hx-js': 'ready' } });

        // design: the brand repo, a theme of its own as the default, slide CSS, and a showcase deck.
        const br = path.join(root, 'brand');
        run(['init', br, '--mode', 'design', '--no-redline'], root);
        copyDir(path.join(br, 'shared/themes/default'), path.join(br, 'shared/themes/acme'));
        edit(path.join(br, 'shared/themes/acme/theme.css'), s => s + '\n:root { --acme-mark: 7; }\n');
        edit(path.join(br, 'shared/theme.css'), s => s.replace('themes/default/theme.css', 'themes/acme/theme.css').replace('--default-theme: default', '--default-theme: acme'));
        // A tie with the engine (.reveal h2, also (0,1,1)): the project's CSS comes after it, so it wins.
        edit(path.join(br, 'shared/project.css'), s => s + '\n.acme-hero h2 { --acme-hero: 3; letter-spacing: 3px; }\n');
        edit(path.join(br, 'shared/project.js'), s => s + "\ndecks.ready(function () { document.documentElement.setAttribute('data-acme-js', 'ready'); });\n");
        run(['new', 'showcase/s1', '--title', 'Showcase'], br);
        addSlides(path.join(br, 'showcase/s1'), '    <section class="acme-hero"><h2>Hero</h2></section>');
        fs.writeFileSync(path.join(br, '.gitignore'), 'package/\npackage.zip\n');
        git(['init', '-q'], br); git(['add', '-A'], br); git(['commit', '-qm', 'brand'], br);
        cases.push({ mode: 'design', proj: br, deck: 'showcase/s1', slides: 3,
          has: ['shared/project.css', 'shared/project.js', 'shared/themes/acme/theme.css'], hasNot: ['shared/themes/default/theme.css'],
          styles: [['.acme-hero h2', '--acme-hero', '3'], ['.acme-hero h2', 'letter-spacing', '3px']], mark: '7', attrs: { 'data-acme-js': 'ready' } });

        // decks: presentations only, the design from the brand repo, and an addition of its own in local.css.
        const tk = path.join(root, 'talks');
        const ini = run(['init', tk, '--mode', 'decks', '--design', br, '--no-redline'], root);
        check(ini.code === 0 && fs.existsSync(path.join(tk, 'shared/themes/acme/theme.css')), 'decks repo: the design came in', ini.out.slice(-300));
        run(['new', 'talks/t1', '--title', 'Talk'], tk);
        edit(path.join(tk, 'shared/local.css'), s => s + '\n.tx-local { --tx-local: 6; }\n');
        edit(path.join(tk, 'shared/local.js'), s => s + "\ndecks.ready(function () { document.documentElement.setAttribute('data-tx-js', document.documentElement.getAttribute('data-acme-js') + '+local'); });\n");
        addSlides(path.join(tk, 'talks/t1'), '    <section class="acme-hero"><h2>Hero</h2><p class="tx-local">Local CSS</p></section>');
        cases.push({ mode: 'decks', proj: tk, deck: 'talks/t1', slides: 3,
          has: ['shared/project.css', 'shared/project.js', 'shared/local.js', 'shared/themes/acme/theme.css'], hasNot: ['shared/themes/default/theme.css'],
          styles: [['.acme-hero h2', '--acme-hero', '3'], ['.acme-hero h2', 'letter-spacing', '3px'], ['.tx-local', '--tx-local', '6']], mark: '7',
          attrs: { 'data-acme-js': 'ready', 'data-tx-js': 'ready+local' } });

        for (const k of cases) {
          const zip = path.join(elsewhere, k.mode + '.zip');
          fs.mkdirSync(elsewhere, { recursive: true });
          publishTo(k.proj, zip);
          const pub = run(['publish', k.deck, '--no-pdf'], k.proj);
          check(pub.code === 0 && fs.existsSync(zip), `${k.mode}: publish hands {zip} to the command`, pub.out.slice(-400));
          if (!fs.existsSync(zip)) continue;
          const names = readZip(zip).map(e => e.name);
          const must = ['index.html', 'README.txt', 'shared/styles.css', 'shared/engine.css', 'shared/scripts.js', 'shared/theme.css', 'shared/local.css', 'shared/vendor/reveal/reveal.js', 'shared/vendor/reveal/reveal.css', ...k.has];
          check(must.every(n => names.includes(n)), `${k.mode}: the zip has the runtime, the theme and the project's CSS`, must.filter(n => !names.includes(n)).join(', '));
          check(!(k.hasNot || []).some(n => names.includes(n)), `${k.mode}: and no theme the deck does not wear`, (k.hasNot || []).filter(n => names.includes(n)).join(', '));
          check(!names.some(n => /^(decks\.json|\.decks\/|\.git\/|brand\/|node_modules\/)|redline/.test(n)), `${k.mode}: nothing of the repo or the studio`, names.filter(n => /^(decks\.json|\.decks\/|\.git\/|brand\/|node_modules\/)|redline/.test(n)).join(', '));

          // Unpacked somewhere else, opened from disk, offline.
          const out = path.join(elsewhere, k.mode);
          for (const e of readZip(zip)) { const f = path.join(out, ...e.name.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, e.data); }
          const r = await renderOffline(path.join(out, 'index.html'), k);
          check(r.ready, `${k.mode}: the unpacked deck starts (Reveal ready, ${k.slides}+ slides)`, JSON.stringify(r.state));
          check(r.failed.length === 0, `${k.mode}: every file it asks for loads`, r.failed.join('\n'));
          check(r.remote.length === 0, `${k.mode}: nothing is asked of the network`, r.remote.join('\n'));
          check(r.errors.length === 0, `${k.mode}: no script errors`, r.errors.join('\n'));
          check(r.state && r.state.badFonts.length === 0 && r.state.fonts > 0, `${k.mode}: its fonts load`, JSON.stringify(r.state && r.state.badFonts));
          check(r.state && r.state.badImgs.length === 0, `${k.mode}: its images load`, JSON.stringify(r.state && r.state.badImgs));
          check(r.state && r.state.styled, `${k.mode}: styles.css and the theme apply (the deck is not unstyled)`, JSON.stringify(r.state));
          for (const [sel, prop, want] of k.styles) {
            const got = r.state && r.state.styles[sel + '|' + prop];
            check(got === want, `${k.mode}: ${sel} gets ${prop} from the project's CSS`, `got ${got}`);
          }
          for (const [attr, want] of Object.entries(k.attrs || {})) {
            check(r.state && r.state.attrs[attr] === want, `${k.mode}: the project's runtime ran (${attr})`, `got ${r.state && r.state.attrs[attr]}`);
          }
          check(r.state && r.state.settled, `${k.mode}: window.decks settled (what the tools wait for)`);
          if (k.mark) check(r.state && r.state.mark === k.mark, `${k.mode}: the design's own theme is the one worn`, `--acme-mark: ${r.state && r.state.mark}`);
        }
      } finally {
        if (!flag('keep')) try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { /* Windows */ }
        else console.log('\n  handover kept at', root);
      }
    },

    // decks publish, no browser: argv substitution, dry run, exit codes, --skip-package.
    async publish() {
      const run = (args, cwd) => { try { return { code: 0, out: execFileSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', stdio: 'pipe' }) }; }
        catch (e) { return { code: e.status, out: String(e.stdout || '') + String(e.stderr || '') }; } };
      const p = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-publish-'));
      try {
        run(['init', p, '--no-redline'], p);
        const title = 'Q3 "review" & \'plan\' $HOME; echo pwned';
        check(run(['new', 'talks/q3', '--title', title], p).code === 0, 'a deck to publish');
        // The command is a stand-in that records the arguments it was given.
        const rec = path.join(p, 'rec.js');
        fs.writeFileSync(rec, 'require("fs").writeFileSync(process.argv[2], JSON.stringify(process.argv.slice(3)));\nprocess.exit(+process.env.REC_EXIT || 0);\n');
        const out = path.join(p, 'argv.json');
        const q = s => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
        const cfg = publish => fs.writeFileSync(path.join(p, 'decks.json'), JSON.stringify({ ignore: ['shared/'], publish }) + '\n');
        const command = q(process.execPath) + ' ' + q(rec) + ' ' + q(out) + ' {package} --state={deck}/state.json --title {title} -n {name} --pdf {pdf} \'it is\' x';
        const got = () => JSON.parse(fs.readFileSync(out, 'utf8'));

        fs.writeFileSync(path.join(p, 'decks.json'), JSON.stringify({ ignore: ['shared/'] }));
        const none = run(['publish', 'talks/q3'], p);
        check(none.code !== 0 && /No "publish" in decks\.json/.test(none.out) && /"command"/.test(none.out), 'no publish configured: an error that shows how to add one', none.out.slice(0, 200));

        cfg(command);
        const deckDir = path.join(p, 'talks', 'q3');
        const dry = run(['publish', 'talks/q3', '--dry-run', '--', 'more args'], p);
        check(dry.code === 0 && !fs.existsSync(out) && !fs.existsSync(path.join(deckDir, 'package')), '--dry-run runs and packages nothing', dry.out.slice(0, 200));
        check(dry.out.includes(JSON.stringify(title)) && dry.out.includes(JSON.stringify(path.join(deckDir, 'package'))) && dry.out.includes(JSON.stringify('more args')),
          '--dry-run prints each resolved argument, extras included', dry.out.slice(0, 600));

        const r = run(['publish', 'talks/q3'], p);
        check(r.code === 0 && fs.existsSync(out), 'publish packages, then runs the command', r.out.slice(-300));
        if (fs.existsSync(out)) {
          const a = got();
          check(a[0] === path.join(deckDir, 'package') && a[1] === '--state=' + deckDir + '/state.json' && a[2] === '--title' && a[3] === title && a[4] === '-n' && a[5] === 'q3',
            'placeholders each fill one argument: a title with spaces and quotes stays whole', JSON.stringify(a));
          check(a[6] === '--pdf' && a[7] === 'it is' && a[8] === 'x' && a.length === 9, 'quotes group words; an empty {pdf} argument is left out', JSON.stringify(a));
        }
        check(fs.existsSync(path.join(deckDir, 'package', 'index.html')) && !fs.existsSync(path.join(deckDir, 'package', 'q3.pdf')), 'the package was made, without a PDF unless asked');

        // --skip-package: no rebuild, so a marker in the package survives.
        const marker = path.join(deckDir, 'package', 'marker.txt');
        fs.writeFileSync(marker, 'x');
        fs.rmSync(out);
        check(run(['publish', 'talks/q3', '--skip-package'], p).code === 0 && fs.existsSync(marker) && fs.existsSync(out), '--skip-package publishes the package as it is');
        fs.rmSync(path.join(deckDir, 'package'), { recursive: true });
        const miss = run(['publish', 'talks/q3', '--skip-package'], p);
        check(miss.code !== 0 && /decks package/.test(miss.out), '--skip-package without a package says so', miss.out.slice(0, 200));

        // Exit code passes through; the string form and a failing command.
        cfg({ command: command + ' y' });
        check(run(['publish', 'talks/q3', '--skip-package', '--dry-run'], p).code === 0, 'the object form works');
        fs.mkdirSync(path.join(deckDir, 'package'), { recursive: true });
        fs.writeFileSync(path.join(deckDir, 'package', 'index.html'), '<html></html>');
        process.env.REC_EXIT = '7';
        try { check(run(['publish', 'talks/q3', '--skip-package'], p).code === 7, "the command's exit code is decks' exit code"); }
        finally { delete process.env.REC_EXIT; }
        cfg(q(process.execPath) + ' -e "process.exit(3)"');
        check(run(['publish', 'talks/q3', '--skip-package'], p).code === 3, 'exit code 3 passes through for the string form');
        // A .cmd shim (what npm installs on Windows) must get the same arguments, whole.
        if (process.platform !== 'win32') process.stdout.write(' (.cmd shim case skipped: not Windows)');
        else {
          const evil = '; echo pwned & echo pwned | echo %PATH% "quoted" ^caret \'single\' (x) trailing\\';
          run(['new', 'talks/evil', '--title', evil], p);
          fs.writeFileSync(path.join(p, 'shim.cmd'), '@echo off\r\n"' + process.execPath + '" "' + rec + '" "' + out + '" %*\r\n');
          cfg('"' + path.join(p, 'shim.cmd') + '" {title} {name}');
          fs.rmSync(out, { force: true });
          const w = run(['publish', 'talks/evil', '--no-pdf'], p);
          const a = fs.existsSync(out) ? got() : null;
          check(w.code === 0 && a && a.length === 2 && a[0].replace(/\s+/g, ' ') === evil.replace(/\s+/g, ' ') && a[1] === 'evil', 'a .cmd shim receives the injection title as one argument', JSON.stringify(a) + w.out.slice(-200));
          check(!/pwned$/m.test(w.out.replace(/echo pwned/g, '')), 'nothing in the title was run as a command');
        }
        cfg('nonexistent-publisher-xyz {package}');
        check(run(['publish', 'talks/q3', '--skip-package'], p).code !== 0, 'a command that cannot start fails');
        // A relative path in the command is the project's, not the deck's.
        fs.mkdirSync(path.join(p, 'tools'), { recursive: true });
        fs.copyFileSync(rec, path.join(p, 'tools', 'rec.js'));
        fs.rmSync(out, { force: true });
        cfg(q(process.execPath) + ' tools/rec.js argv.json {name}');
        const rel = run(['publish', 'talks/q3', '--skip-package'], p);
        check(rel.code === 0 && fs.existsSync(out) && got()[0] === 'q3', 'the command runs in the project folder: tools/rec.js and argv.json are found there', rel.out.slice(-300));

        // --zip: the package's files at the zip's root, index.html first, each one intact.
        const zipFile = path.join(deckDir, 'package.zip');
        const pz = run(['package', 'talks/q3', '--no-pdf', '--zip'], p);
        check(pz.code === 0 && fs.existsSync(zipFile), 'package --zip writes <deck>/package.zip', pz.out.slice(-300));
        if (fs.existsSync(zipFile)) {
          const entries = readZip(zipFile);
          const pkgDir = path.join(deckDir, 'package');
          const onDisk = (function walk(d, o = []) {
            for (const e of fs.readdirSync(d, { withFileTypes: true })) { const x = path.join(d, e.name); if (e.isDirectory()) walk(x, o); else o.push(x); }
            return o;
          })(pkgDir);
          const { crc32 } = require(path.join(__dirname, '..', 'tools', 'lib', 'zip.js'));
          check(entries.length === onDisk.length && entries[0].name === 'index.html' && !entries.some(e => e.name.includes('\\') || e.name.startsWith('package/')),
            'the zip holds every file of the package at its root, index.html first', entries.slice(0, 3).map(e => e.name).join(', '));
          const bad = entries.filter(e => { const d = path.join(pkgDir, e.name); return !fs.existsSync(d) || !e.data.equals(fs.readFileSync(d)) || crc32(e.data) !== e.crc; });
          check(bad.length === 0, 'every entry unpacks to the file on disk, with its CRC', bad.map(e => e.name).join(', '));
          const ut = require('child_process').spawnSync('unzip', ['-tq', zipFile], { encoding: 'utf8' });
          if (!ut.error) check(ut.status === 0, 'unzip -t finds no error in it', (ut.stdout || '') + (ut.stderr || ''));
        }
        check(run(['package', 'talks/q3', '--no-pdf'], p).code === 0 && !fs.existsSync(zipFile), 'packaging without --zip removes an old zip');

        // {zip} in the publish command makes the zip and hands over its path.
        fs.rmSync(out, { force: true });
        cfg(q(process.execPath) + ' tools/rec.js argv.json {zip}');
        const pzr = run(['publish', 'talks/q3', '--no-pdf'], p);
        check(pzr.code === 0 && fs.existsSync(zipFile) && fs.existsSync(out) && got()[0] === zipFile, '{zip} makes the zip and passes its path', pzr.out.slice(-300));
        fs.rmSync(zipFile, { force: true });
        const nz = run(['publish', 'talks/q3', '--skip-package'], p);
        check(nz.code !== 0 && /--zip/.test(nz.out), '--skip-package with {zip} and no zip says how to make one', nz.out.slice(0, 200));

        // .gitignore: init has package.zip; update adds it only where package/ is ignored, and nothing else.
        const gi = path.join(p, '.gitignore');
        check(/^package\.zip$/m.test(fs.readFileSync(gi, 'utf8')), 'init gitignores package.zip');
        fs.writeFileSync(gi, 'node_modules/\npackage/\n');
        run(['update'], p);
        const g1 = fs.readFileSync(gi, 'utf8');
        check(/^package\.zip$/m.test(g1) && !/^screenshots/m.test(g1), 'update adds package.zip beside package/, and not the lines taken out', g1);
        fs.writeFileSync(gi, 'node_modules/\n');
        run(['update'], p);
        check(!/package/.test(fs.readFileSync(gi, 'utf8')), 'update leaves a .gitignore without package/ alone');
      } finally { fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
    },

    // The CLI, no browser: init, new, and update's manifest rules.
    async cli() {
      const run = (args, cwd) => { try { return { code: 0, out: execFileSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', stdio: 'pipe' }) }; }
        catch (e) { return { code: e.status, out: String(e.stdout || '') + String(e.stderr || '') }; } };
      const p = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-cli-'));
      try {
        check(run(['init', p, '--no-redline'], p).code === 0, 'init succeeds');
        const man = () => JSON.parse(fs.readFileSync(path.join(p, 'shared', '.decks-manifest.json'), 'utf8'));
        check(fs.existsSync(path.join(p, 'shared', 'scripts.js')) && Object.keys(man().files).length > 50, 'the runtime is vendored, with a manifest', Object.keys(man().files).length);
        check(fs.existsSync(path.join(p, 'shared', 'theme.css')) && !man().files['shared/theme.css'], 'theme.css is written and is the project\'s, not in the manifest');
        check(fs.existsSync(path.join(p, 'shared', 'project.css')) && !man().files['shared/project.css'], 'project.css is written and is the project’s, not in the manifest');
        check(['project.js', 'local.js'].every(f => fs.existsSync(path.join(p, 'shared', f)) && !man().files['shared/' + f]) && man().files['shared/engine.css'], 'project.js and local.js are the project’s; engine.css is the tool’s');
        check(fs.existsSync(path.join(p, 'decks.json')) && fs.existsSync(path.join(p, '.claude', 'skills', 'apply-review', 'SKILL.md')), 'decks.json and the skills');
        check(/shared\/docs\/DECKS\.md/.test(fs.readFileSync(path.join(p, 'CLAUDE.md'), 'utf8')), 'CLAUDE.md points at the guide');
        const gi = fs.readFileSync(path.join(p, '.gitignore'), 'utf8').split(/\r?\n/);
        check(['node_modules/', 'screenshots/', 'package/', '.redline/'].every(l => gi.includes(l)), '.gitignore: node_modules, screenshots, packages, review notes', gi.join(' | '));
        check(run(['init', p, '--no-redline'], p).code !== 0, 'a second init is refused');
        const n = run(['new', 'talks/2026/kickoff', '--title', 'Kick & off'], p);
        const deck = path.join(p, 'talks', '2026', 'kickoff', 'index.html');
        const html = fs.existsSync(deck) ? fs.readFileSync(deck, 'utf8') : '';
        check(n.code === 0 && /href="\.\.\/\.\.\/\.\.\/shared\/styles\.css"/.test(html) && !/"\.\.\/shared\//.test(html), 'new: paths fixed for a deck three folders down', n.out.slice(0, 200));
        check(/<title>Kick &amp; off<\/title>/.test(html), 'new: the title, escaped');
        check(run(['new', 'talks/2026/kickoff'], p).code !== 0, 'new refuses to overwrite');
        check(/All checks passed/.test(run(['check'], p).out), 'decks check passes in a fresh project');
        check(/0 unchanged|unchanged/.test(run(['update', '--dry-run'], p).out), 'update --dry-run reports');
        // An edited file is kept; the project's own files are never touched.
        const styles = path.join(p, 'shared', 'styles.css');
        fs.appendFileSync(styles, '\n/* mine */\n');
        fs.mkdirSync(path.join(p, 'shared', 'themes', 'mine'), { recursive: true });
        fs.writeFileSync(path.join(p, 'shared', 'themes', 'mine', 'theme.css'), '/* mine */');
        fs.writeFileSync(path.join(p, 'shared', 'theme.css'), '/* my default */');
        // A tool file the project never touched, but from an older version: its
        // manifest hash is what is on disk, and that differs from this package.
        const scripts = path.join(p, 'shared', 'scripts.js');
        fs.writeFileSync(scripts, '/* old runtime */');
        const hash = t => require('crypto').createHash('sha256').update(Buffer.from(t.replace(/\r\n/g, '\n'))).digest('hex').slice(0, 16);
        // …and one the new version no longer ships.
        fs.writeFileSync(path.join(p, 'shared', 'obsolete.js'), '/* gone */');
        const m = man();
        m.files['shared/scripts.js'] = hash('/* old runtime */');
        m.files['shared/obsolete.js'] = hash('/* gone */');
        fs.writeFileSync(path.join(p, 'shared', '.decks-manifest.json'), JSON.stringify(m));
        const u = run(['update'], p);
        check(u.code === 0, 'update succeeds', u.out.slice(0, 300));
        check(fs.readFileSync(scripts, 'utf8') === fs.readFileSync(path.join(REPO, 'shared', 'scripts.js'), 'utf8'), 'an untouched old file is updated');
        check(/\/\* mine \*\//.test(fs.readFileSync(styles, 'utf8')) && /Kept[\s\S]*shared\/styles\.css/.test(u.out), 'an edited file is kept, and said so', u.out.slice(0, 400));
        check(!fs.existsSync(path.join(p, 'shared', 'obsolete.js')) && /Removed[\s\S]*obsolete\.js/.test(u.out), 'a file the tool no longer ships is removed');
        check(fs.readFileSync(path.join(p, 'shared', 'theme.css'), 'utf8') === '/* my default */' && fs.existsSync(path.join(p, 'shared', 'themes', 'mine', 'theme.css')), 'theme.css and the project\'s own theme are untouched');
        run(['update', '--force'], p);
        check(!/\/\* mine \*\//.test(fs.readFileSync(styles, 'utf8')), '--force replaces the edited file');
        // A project from before project.js: update writes one, and keeps the one it has.
        fs.rmSync(path.join(p, 'shared', 'project.js'));
        fs.writeFileSync(path.join(p, 'shared', 'local.js'), '/* mine */\n');
        const u2 = run(['update'], p);
        check(fs.existsSync(path.join(p, 'shared', 'project.js')) && /project\.js \(yours from now on\)/.test(u2.out) && fs.readFileSync(path.join(p, 'shared', 'local.js'), 'utf8') === '/* mine */\n', 'update writes a missing project.js and leaves local.js alone', u2.out.slice(0, 300));
        // The project's own page-* and card-* partials go to the paged libraries;
        // an agenda's link to a deck's section id is a note, not a failure.
        fs.copyFileSync(path.join(REPO, 'shared', 'theme.css'), path.join(p, 'shared', 'theme.css'));   // the test above wrote stubs
        fs.rmSync(path.join(p, 'shared', 'themes', 'mine'), { recursive: true, force: true });
        const ps = path.join(p, 'brand', 'slides');
        fs.mkdirSync(ps, { recursive: true });
        const cfgFile = path.join(p, 'decks.json');
        fs.writeFileSync(cfgFile, JSON.stringify({ ...JSON.parse(fs.readFileSync(cfgFile, 'utf8')), partials: ['brand/slides'] }, null, 2));
        fs.writeFileSync(path.join(ps, 'page-flyer.html'), '<!-- A flyer page. -->\n<section><h2>Flyer</h2></section>\n');
        fs.writeFileSync(path.join(ps, 'card-hook-x.html'), '<!-- A hook card. -->\n<section><h2>Hook</h2></section>\n');
        fs.writeFileSync(path.join(ps, 'agenda-x.html'), '<!-- An agenda. -->\n<section><h2>Agenda</h2><p><a href="#introduction">Introduction</a></p></section>\n');
        const lib = run(['library'], p);
        const libRead = f => { try { return fs.readFileSync(path.join(p, 'slide-library', f), 'utf8'); } catch (e) { return ''; } };
        check(lib.code === 0 && /id="agenda-x"/.test(libRead('index.html')) && !/id="(page-flyer|card-hook-x)"/.test(libRead('index.html')), 'library: a project slide on the 16:9 deck, its page and card not', lib.out.slice(-300));
        check(/id="page-flyer"/.test(libRead('pages/index.html')) && /id="card-hook-x"/.test(libRead('social/index.html')), 'library: page-* in the page library, card-* in the card library');
        check(/note: #introduction/.test(lib.out), 'library: the agenda\'s dead link is noted', lib.out.slice(-300));
        const chkRun = require('child_process').spawnSync(process.execPath, [CLI, 'check'], { cwd: p, encoding: 'utf8' });
        const chk = { code: chkRun.status, out: String(chkRun.stdout) + String(chkRun.stderr) };
        check(chk.code === 0 && /\[links\][^\n]*#introduction/.test(chk.out), 'check: a dead link in the library is a note, not a failure', chk.out.slice(-500));
      } finally { fs.rmSync(p, { recursive: true, force: true }); }
    },

    // The server's own contract, no browser.
    async studio() {
      reset();
      const hello = await (await fetch(`${origin}/_studio/hello`)).json();
      check(hello.studio === 1 && hello.redline === true, 'hello answers, with Redline', JSON.stringify(hello));
      const front = await (await fetch(`${origin}/`)).text();
      check(front.includes('fixture-deck') && front.includes('other-deck'), 'front page lists the decks');
      const deckRes = await fetch(`${origin}/${DECK}/`, { headers: { accept: 'text/html', 'user-agent': 'Mozilla/5.0 Chrome/140' } });
      check(deckRes.headers.get('cache-control') === 'no-store', 'a deck is no-store, so it never sits in the back/forward cache holding its streams', deckRes.headers.get('cache-control'));
      check((await fetch(`${origin}/shared/styles.css`)).headers.get('cache-control') === 'no-cache', '…while its assets stay no-cache');
      fs.mkdirSync(path.join(dir, DECK, 'screenshots'), { recursive: true });
      fs.writeFileSync(path.join(dir, DECK, 'screenshots', 'index.html'), '<title>gallery</title>');
      check(!(await (await fetch(`${origin}/`)).text()).includes('screenshots/index.html'), 'front page leaves out screenshot galleries');
      const evil = await fetch(`${origin}/_studio/fs/write?p=x.txt`, { method: 'POST', body: 'x', headers: { Origin: 'https://evil.example' } });
      check(evil.status === 403, 'a write from another origin is refused', evil.status);
      check(!fs.existsSync(path.join(dir, 'x.txt')), '…and nothing was written');
      const climb = await fetch(`${origin}/_studio/fs/read?p=../etc`);
      check(climb.status === 403, '.. is refused', climb.status);
      fs.mkdirSync(path.join(dir, '.git'), { recursive: true });
      fs.writeFileSync(path.join(dir, '.git', 'config'), 'secret');
      check((await fetch(`${origin}/.git/config`)).status !== 200, '.git is never served');
      check((await fetch(`${origin}/_studio/fs/read?p=.git/config`)).status === 403, '.git is never read through the API');
      const w = await fetch(`${origin}/_studio/fs/write?p=${DECK}/probe.txt`, { method: 'POST', body: 'hello' });
      check(w.ok && fs.readFileSync(path.join(dir, DECK, 'probe.txt'), 'utf8') === 'hello', 'a same-origin write lands');
      const r = await fetch(`${origin}/_studio/fs/read?p=${DECK}/probe.txt`);
      check(r.ok && (await r.text()) === 'hello' && r.headers.get('x-mtime'), 'read returns the bytes and an mtime');
      const bad = await fetch(`${origin}/_studio/run`, { method: 'POST', body: JSON.stringify({ task: 'rm', deck: DECK }) });
      check(bad.status === 400, 'an unknown task is refused', bad.status);
      fs.rmSync(path.join(dir, DECK, 'probe.txt'));
      check(!(await (await fetch(`${origin}/_studio/hello`)).json()).dev, 'not in dev mode unless asked');
      const notDev = await fetch(`${origin}/_studio/run`, { method: 'POST', body: JSON.stringify({ task: 'test' }) });
      check(notDev.status === 400, 'the test-suite task exists only in --dev', notDev.status);
      // --dev: the page's errors are printed in the studio's terminal.
      const dev = await startStudio(dir, 8900 + Math.floor(Math.random() * 90), ['--dev'], env.redlineDir);
      try {
        check((await (await fetch(`${dev.origin}/_studio/hello`)).json()).dev === true, '--dev says so in hello');
        await fetch(`${dev.origin}/_studio/log`, { method: 'POST', body: JSON.stringify({ level: 'error', msg: 'boom from the page', where: 'redline.ext.js:1:1' }) });
        await fetch(`${dev.origin}/_studio/fs/write?p=${DECK}/probe.txt`, { method: 'POST', body: 'x' });
        await sleep(300);
        check(/\[browser error\] boom from the page/.test(dev.output()), 'a browser error prints in the terminal', dev.output().slice(-300));
        check(/write .*probe\.txt/.test(dev.output()), 'writes are logged');
        fs.rmSync(path.join(dir, DECK, 'probe.txt'));
      } finally { await dev.stop(); }
      // No Redline: the studio still serves, and says there are no review tools.
      const bare = await startStudio(dir, 8990 + Math.floor(Math.random() * 9), [], path.join(dir, 'no-redline-here'));
      try {
        await sleep(300);   // resolved on the URL line; the rest follows it
        check(/NO REVIEW TOOLS/.test(bare.output()), 'without Redline the studio says there are no review tools', bare.output().slice(0, 300));
        check(!(await (await fetch(`${bare.origin}/${DECK}/`, { headers: { accept: 'text/html', 'user-agent': 'Mozilla/5.0 Chrome/140' } })).text()).includes('data-redline-client'), '…and serves decks without the overlay');
      } finally { await bare.stop(); }
    },

    // The agent toolbar (@umage.ai/redline-agent, Redline 0.9+): on by default
    // when installed, off with decks.json "agent": false. A is the Agent's,
    // + is + Slide: neither takes the other's key.
    async agent(c) {
      reset();
      const out = env.studioOutput();
      if (/No agent toolbar · (not installed|this Redline is too old)/.test(out)) {
        check(true, 'skipped: no agent package or an older Redline (' + /No agent toolbar · (.*)/.exec(out)[1] + ')');
        return;
      }
      check(/Agent toolbar on .*runs stand-in/.test(out), 'the studio says the agent toolbar is on, with what it runs', out.slice(0, 600));
      const config = async o => (await (await fetch(`${o}/__redline/config`, { headers: { 'x-redline': '1' } })).json()).extensions || [];
      const exts = await config(origin);
      check(exts.some(u => /agent/.test(u)), 'Redline lists the agent panel', JSON.stringify(exts));
      const rows = `r.querySelectorAll('.umx-modal[data-kind=add] .umx-row[data-i]').length > 3`;
      const bar = `[...r.querySelectorAll('.bar button[data-ext]')].map(b => b.dataset.ext + ':' + (b.querySelector('kbd')?.textContent || '')).join(' ')`;
      // Three pages in a row: each holds two event streams (live reload, the
      // agent's status), and pages left behind used to keep theirs (see
      // serveFile), starving the third page's module loads.
      for (let i = 0; i < 3; i++) {
        await open(c, 2, 'e');
        const both = await srWait(c, `r.querySelector('.bar button[data-ext="agent"]') && r.querySelector('.bar button[data-ext="umage-deck"]')`, { tries: 50 });
        if (!check(both, `the deck tools and the Agent button are both on the bar (page ${i + 1})`, await sr(c, bar))) break;
        if (i === 0) check(/agent:A(\s|$)/.test(await sr(c, bar)), 'the Agent button has A', await sr(c, bar));
        await key(c, '+');
        await srWait(c, rows, { tries: 30 });
        if (!check(await sr(c, rows), `+ opens + Slide with the Agent button loaded (page ${i + 1})`, await sr(c, bar))) break;
      }
      const cfgFile = path.join(dir, 'decks.json');
      const before = fs.readFileSync(cfgFile, 'utf8');
      fs.writeFileSync(cfgFile, JSON.stringify({ ...JSON.parse(before), agent: false }));
      const off = await startStudio(dir, 8980 + Math.floor(Math.random() * 9), [], env.redlineDir);
      try {
        await sleep(300);
        check(/No agent toolbar · off in decks.json/.test(off.output()), 'decks.json "agent": false turns it off, and says so', off.output().slice(0, 600));
        check(!(await config(off.origin)).some(u => /agent/.test(u)), '…and Redline has no agent panel');
      } finally { await off.stop(); fs.writeFileSync(cfgFile, before); }
    },

    // Redline on the studio: injection rules, direct edits, the deck tools on its bar.
    async redline(c) {
      reset();
      const page = async (q, ua) => (await fetch(`${origin}/${DECK}/${q}`, { headers: { accept: 'text/html', 'user-agent': ua } })).text();
      check((await page('', 'Mozilla/5.0 Chrome/140')).includes('data-redline-client'), 'a deck gets the overlay');
      check(!(await page('', 'Mozilla/5.0 HeadlessChrome/140')).includes('data-redline-client'), 'not in headless Chrome (shoot.js, export-pdf.js, check.js)');
      check(!(await page('?print-pdf', 'Mozilla/5.0 Chrome/140')).includes('data-redline-client'), 'not in ?print-pdf');
      check(!(await (await fetch(`${origin}/`, { headers: { accept: 'text/html' } })).text()).includes('data-redline-client'), 'not on the front page');
      check((await (await fetch(`${origin}/_studio/decks`)).json()).some(d => d.rel === `${DECK}/index.html`), '/_studio/decks lists the decks');
      check(!fs.existsSync(path.join(dir, 'shared', 'editor.js')), 'the classic editor is gone');

      // A direct edit: entity kept, a one-line diff, draft marks cleared.
      fs.writeFileSync(deckFile, read().replace('<section id="intro">', '<section id="intro" data-draft="text">').replace('<p class="subhead">', '<p class="subhead" data-draft>'));
      const lines = read().split('\n');
      const edit = async (from, to) => (await fetch(`${origin}/__redline/edit`, { method: 'POST', headers: { 'x-redline': '1', 'content-type': 'application/json' },
        body: JSON.stringify({ from, to, tag: 'p', url: `${origin}/${DECK}/#/intro` }) })).json();
      const r = await edit('First paragraph — with an entity', 'First paragraph — with an entity, edited — twice');
      check(r.ok, 'Redline applies text with a named entity in it', JSON.stringify(r));
      const after = read().split('\n');
      const changed = after.filter((l, i) => l !== lines[i]);
      check(/<p class="subhead">First paragraph &mdash; with an entity, edited &mdash; twice<\/p>/.test(read()), 'entities spelled as the deck spells them, draft mark gone', changed.join(' | '));
      check(/<section id="intro">/.test(read()), 'the section loses its draft mark with its last draft text');
      check(after.length === lines.length && changed.length === 2, 'only those two lines change', changed.join(' | '));
      const dup = await edit('Item one', 'x');
      check(!dup.ok, 'text that is not in a <p> is refused', JSON.stringify(dup));

      // In the browser: E opens Redline's text mode, the deck tools are on its bar.
      await sleep(400);
      await open(c, 1, 'e');
      check(await sr(c, `/Text/.test(r.querySelector('.bar button.on')?.textContent || '')`), 'E opens Redline in text mode');
      check(await sr(c, `['umage-play','umage-deck'].every(id => r.querySelector('.bar button[data-ext="' + id + '"]')) && !r.querySelector('.bar button[data-ext="umage-add"]')`), 'the bar carries ▶ and Deck, not the whole set');
      await sr(c, `r.querySelector('.bar button[data-ext="umage-deck"]').click()`);
      await srWait(c, `r.querySelector('.xbar[data-toolbar="umage-deck"]')`, { tries: 20 });
      check(await sr(c, `['umage-play','umage-slide','umage-decks','umage-preview','umage-add','umage-settings'].every(id => r.querySelector('.xbar button[data-ext="' + id + '"]'))`), 'Deck opens a toolbar with the deck tools');
      await key(c, 'Escape');
      check(await sr(c, `!r.querySelector('.xbar') && !!r.querySelector('.bar button[data-ext="umage-deck"]')`), '…and Esc goes back to the main bar');
      check(await ev(c, `document.documentElement.classList.contains('umage-reviewing')`), 'the page knows it is being reviewed (zoom and kiosk hold)');
      check(await ev(c, `window.umageRedline.page() === '/${DECK}#intro'`), 'notes are keyed by the slide id', await ev(c, `window.umageRedline.page()`));
      await key(c, 'ArrowRight');
      await sleep(600);
      check(await ev(c, `window.umageRedline.page() === '/${DECK}#slide-3'`), '…or by its number', await ev(c, `window.umageRedline.page()`));
      await key(c, 'n');
      await sleep(500);
      check(await ev(c, `document.querySelector('.reveal').style.width.startsWith('calc(100% - ')`), 'the deck is laid out beside the notes panel', await ev(c, `document.querySelector('.reveal').style.width`));
      await key(c, 'n');
      await sleep(300);
      check(await ev(c, `!document.querySelector('.reveal').style.width`), '…and back to full width when it closes');
      await key(c, ',');
      await sheetUp(c);
      check(await sr(c, `!!r.querySelector('.umx-sheet:not([hidden])')`), 'comma opens the settings sheet');
      check(await ev(c, `document.querySelector('.reveal').style.width === 'calc(100% - 460px)'`), 'the deck is laid out beside the sheet', await ev(c, `document.querySelector('.reveal').style.width`));
      await sr(c, `(() => { const i = r.querySelector('.umx-sheet [data-set="title"]'); i.focus(); })()`);
      await type(c, 'xa,');
      await sleep(300);
      check(await ev(c, `Reveal.getIndices().h === 2 && !Reveal.isOverview()`), 'typing in the sheet does not drive the deck');
      check(await sr(c, `!r.querySelector('.umx-modal') && !!r.querySelector('.umx-sheet:not([hidden])')`), '…nor the overlay’s keys');
    },

    // A print report (and any other full page) gets Redline alone: comment and text edits save to
    // the right file; fragments, opted-out pages and galleries get nothing.
    async reports(c) {
      reset();
      const R = path.join(dir, 'reports');
      const REPORT = 'reports/2026-12/status.html';
      const reportFile = path.join(dir, REPORT);
      const doc = (head, body) => `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n${head}\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
      fs.mkdirSync(path.join(R, '2026-12'), { recursive: true });
      fs.mkdirSync(path.join(R, 'screenshots'), { recursive: true });
      fs.writeFileSync(path.join(R, 'report.css'), '.wrap { max-width: 760px; margin: 40px auto; font: 20px/1.6 sans-serif; }\n');
      const reportSrc = doc('<title>Status report</title>\n<link rel="stylesheet" href="../report.css">',
        '<div class="wrap">\n  <h1>Programme status</h1>\n  <p class="lede">Overall on track &mdash; two risks remain.</p>\n  <h2>Risks</h2>\n  <p class="risk">Supplier delivery may slip a week.</p>\n</div>');
      fs.writeFileSync(reportFile, reportSrc);
      fs.writeFileSync(path.join(R, 'plain.html'), doc('<title>Plain page</title>', '<p>Just a page.</p>'));
      fs.writeFileSync(path.join(R, 'partial.html'), '<!-- a fragment -->\n<section>\n  <p>Part of something.</p>\n</section>\n');
      fs.writeFileSync(path.join(R, 'private.html'), doc('<title>Private</title>\n<meta name="decks-redline" content="off">', '<p>Not for review.</p>'));
      fs.writeFileSync(path.join(R, 'screenshots', 'index.html'), doc('<title>Shots</title>', '<p>A gallery.</p>'));
      const errors = [];
      let listening = false;
      c.on('Runtime.exceptionThrown', p => { if (listening) errors.push((p.exceptionDetails.exception && p.exceptionDetails.exception.description) || p.exceptionDetails.text); });
      try {
        const get = async (rel, ua = 'Mozilla/5.0 Chrome/140') => (await fetch(`${origin}/${rel}`, { headers: { accept: 'text/html', 'user-agent': ua } })).text();
        const has = s => s.includes('data-redline-client');
        const report = await get(REPORT);
        check(has(report) && report.includes('data-decks-page'), 'a report gets Redline, and what opens it');
        check(fs.readFileSync(reportFile, 'utf8') === reportSrc, '…in the response only, never in the file');
        check(has(await get('reports/plain.html')), 'a plain full page gets it too');
        check(!has(await get('reports/partial.html')), 'not a fragment (no <html>, no <body>)');
        check(!has(await get('reports/private.html')), 'not a page with <meta name="decks-redline" content="off">');
        check(!has(await get('reports/screenshots/')), 'not a screenshot gallery');
        check(!has(await get(REPORT, 'Mozilla/5.0 HeadlessChrome/140')), 'not in headless Chrome');
        check(!has(await get(REPORT + '?print-pdf')), 'not in ?print-pdf');
        const deckPage = await get(`${DECK}/`);
        check(has(deckPage) && !deckPage.includes('data-decks-page'), 'a deck is served as before (its own keys, no page boot)');
        const listed = await (await fetch(`${origin}/_studio/decks`)).json();
        const kindOf = rel => (listed.find(d => d.rel === rel) || {}).kind;
        check(kindOf(REPORT) === 'report' && kindOf(`${DECK}/index.html`) === 'deck' && kindOf('reports/plain.html') === 'page'
          && kindOf('reports/partial.html') === 'fragment' && kindOf('reports/private.html') === 'off', '/_studio/decks lists reports and says what each page is', JSON.stringify(listed.map(d => [d.rel, d.kind])));
        check(/status\.html<\/small><b>status\.html <i>report<\/i>/.test(await (await fetch(`${origin}/`, { headers: { accept: 'text/html' } })).text()), 'the front page labels a report');

        // In the browser: the launcher, no deck tools, nothing thrown.
        await c.send('Runtime.enable');
        await c.send('Page.navigate', { url: `${origin}/_studio/hello` });
        await sleep(300);
        await ev(c, `try { sessionStorage.clear(); localStorage.clear(); } catch (e) {}`);
        listening = true;
        await c.send('Page.navigate', { url: `${origin}/${REPORT}?redline` });
        check(await srWait(c, `r.querySelector('.launcher') && r.querySelector('.launcher').offsetWidth > 0`, { tries: 60 }), 'the report shows Redline’s launcher');
        await sleep(800);
        check(await ev(c, `!window.umageRedline && !window.umageReview && !document.documentElement.classList.contains('umage-reviewing')`), 'the deck tools step aside');
        const clickOn = async sel => {
          const p = await ev(c, `(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: Math.round(b.x + 20), y: Math.round(b.y + b.height / 2) }; })()`);
          await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
          await sleep(150);
          for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
        };

        // C: a comment, saved to .redline/ under the report's path.
        await key(c, 'c');
        check(await srWait(c, `/Comment/.test(r.querySelector('.bar button.on')?.textContent || '')`, { tries: 20 }), 'C opens Redline in comment mode');
        await clickOn('.lede');
        check(await srWait(c, `r.querySelector('.pop textarea')`, { tries: 20 }), 'a click on the report opens a comment');
        await sr(c, `r.querySelector('.pop textarea').focus()`);
        await type(c, 'Name the two risks here');
        await key(c, 'Enter', 2);   // Ctrl+Enter
        let note = null;
        for (let i = 0; i < 30 && !note; i++) { await sleep(200); note = (await notes()).find(n => /Name the two risks/.test(n.text || n.body || JSON.stringify(n))); }
        check(note && /\/reports\/2026-12\/status\.html/.test(note.page), 'the comment is saved, keyed by the report’s path', note ? note.page : 'no note');
        const md = fs.existsSync(path.join(dir, '.redline')) ? JSON.stringify(fs.readdirSync(path.join(dir, '.redline'), { recursive: true })) : '';
        check(/status/.test(md), '…in .redline/', md);

        // E: a text edit, written into the report's own file.
        await key(c, 'Escape');
        await sleep(300);
        await key(c, 'e');
        check(await srWait(c, `/Text/.test(r.querySelector('.bar button.on')?.textContent || '')`, { tries: 20 }), 'E sets text mode');
        await clickOn('.risk');
        check(await srWait(c, `r.querySelector('.ed')`, { tries: 30 }), 'a click on a paragraph edits it');
        await sr(c, `(() => { const ed = r.querySelector('.ed'); ed.focus(); const g = getSelection(), rg = document.createRange(); rg.selectNodeContents(ed); g.removeAllRanges(); g.addRange(rg); })()`);
        await type(c, 'Supplier delivery slips a week.');
        await key(c, 'Enter');
        check(await srWait(c, `r.querySelector('.pop .btn.apply:not([disabled])')`, { tries: 40 }), 'Redline offers to apply it to the file');
        await sr(c, `r.querySelector('.pop .btn.apply').click()`);
        let written = false;
        for (let i = 0; i < 30 && !written; i++) { await sleep(200); written = fs.readFileSync(reportFile, 'utf8').includes('slips a week'); }
        const after = fs.readFileSync(reportFile, 'utf8');
        const changed = after.split('\n').filter((l, i) => l !== reportSrc.split('\n')[i]);
        check(written && changed.length === 1 && /<p class="risk">Supplier delivery slips a week\.<\/p>/.test(after), 'the edit lands in the report, one line', changed.join(' | '));
        check(after.includes('&mdash;') && !after.includes('data-decks-page'), '…the rest of the file as it was');
        check(await waitFor(c, `/slips a week/.test(document.querySelector('.risk')?.textContent || '')`, { tries: 50 }), 'the report reloads and shows it (live reload)');
        await srWait(c, `r.querySelector('.bar')`, { tries: 30 });
        listening = false;
        check(errors.length === 0, 'nothing thrown on the report', errors.join('\n'));
      } finally {
        listening = false;
        fs.rmSync(R, { recursive: true, force: true });
      }
    },

    // An outside write (an agent) reloads the deck and Redline comes back as it was.
    async reload(c) {
      reset();
      await open(c, 2, 'e');
      await key(c, 'n');
      await sleep(500);
      await reloading(c, async () => fs.writeFileSync(deckFile, read().replace('Item one', 'Item one (agent)')));
      check(await ev(c, `Reveal.getIndices().h`) === 2, 'lands on the same slide');
      check(await sr(c, `/Text/.test(r.querySelector('.bar button.on')?.textContent || '')`), 'back in text mode');
      check(await ev(c, `window.umageRedline.panelState().open`), 'notes panel open again');
      check(await ev(c, `Reveal.getCurrentSlide().textContent.includes('(agent)')`), 'shows the agent’s text');
    },

    // Present online: the studio job builds the right launch, and ?present is a talk, not a review.
    async online(c) {
      reset();
      const run = async body => (await (await fetch(`${origin}/_studio/run`, { method: 'POST', body: JSON.stringify({ task: 'present', deck: DECK, dry: true, ...body }) })).text());
      const plain = await run({ window: true });
      check(/--app=file:\/\/\/\S*2026\/fixture-deck\/index\.html\?present\b/.test(plain), 'opens the deck from disk with ?present', plain.slice(0, 400));
      check(/--user-data-dir=\S*umage-present-chrome/.test(plain) && /--disable-backgrounding-occluded-windows/.test(plain), 'its own profile, never throttled when covered');
      check(process.platform !== 'win32' || /--window-size=1294,757\b/.test(plain), 'the window is sized so the content is 1280×720', plain.slice(0, 400));
      check(/"ok":true/.test(plain), 'the dry run succeeds');
      const big = await run({ size: '1920x1080', fullscreen: true, slide: '3' });
      check(/--start-fullscreen/.test(big) && !/--window-size/.test(big) && /\?present#\/2\b/.test(big), 'full screen, from slide 3', big.slice(0, 400));
      const odd = await run({ size: '99999x1; calc', browser: 'netscape', window: true });
      check(!/99999|calc/.test(odd) && /umage-present-chrome/.test(odd), 'anything else falls back to Chrome at 1280×720');
      // Frameless, the default: the viewer when this machine has one, a browser window (said) when it has not.
      const bare = await run({ slide: '3' });
      check(/--window-borderless/.test(bare) && /--url=\/res\/2026\/fixture-deck\/index\.html\?present#\/2/.test(bare) && !/--app=/.test(bare)
        || /frameless viewer is not available/.test(bare), 'frameless launches the viewer (or says why it cannot)', bare.slice(0, 400));
      // ?present: no overlay, and the review keys do nothing.
      await c.send('Page.navigate', { url: `${origin}/_studio/hello` });
      await sleep(300);
      await c.send('Page.navigate', { url: `${origin}/${DECK}/?present&redline#/1` });
      await sleep(600);
      await ready(c);
      await key(c, 'e');
      await sleep(1200);
      check(await ev(c, `!document.querySelector('redline-root') && !window.umageReview`), '?present: no overlay, no review keys');
      await open(c, 1, ',');
      await sheetUp(c);
      check(await sr(c, `/Launch/.test(r.querySelector('.umx-set-row[data-row="Launch"] [data-set=runPresent]')?.textContent || '')`), 'the settings sheet has ▶ Launch');
      await press(c, 'presentBrowser', 'edge');
      await sleep(300);
      check(await sr(c, `r.querySelector('[data-set=presentBrowser].on')?.dataset.val === 'edge'`) && await ev(c, `JSON.parse(localStorage.getItem('umage-present')).browser === 'edge'`),
        'Browser switches, and is kept in this browser');
      check(!read().includes('umage-present') && !/data-present/.test(read()), '…not in the deck');
      check((await (await fetch(`${origin}/_studio/hello`)).json()).tasks.includes('present'), 'hello lists the tasks it can run');
    },

    // + Slide: the partial goes in after the current slide, every text marked draft, with a note asking for its copy.
    async add(c) {
      reset();
      await open(c, 2, '+');
      await srWait(c, `r.querySelectorAll('.umx-modal[data-kind=add] .umx-row[data-i]').length > 3`, { tries: 50 });
      check(/after slide 3/.test(await sr(c, `r.querySelector('.umx-add-where').textContent`)), 'says where the slide goes');
      await type(c, 'offerings');
      await sleep(300);
      await key(c, 'Enter');
      await sleep(400);
      check(/offerings/.test(await sr(c, `(r.querySelector('.umx-add-detail b') || {}).textContent || ''`)), 'the search finds the partial and Enter picks it');
      await type(c, 'Three ways we deploy.');
      await reloading(c, () => sr(c, `r.querySelector('[data-add=go]').click()`));
      const s = await ev(c, `(s => ({ h: Reveal.getIndices().h, draft: s.getAttribute('data-draft'), texts: s.querySelectorAll('[data-draft]').length }))(Reveal.getCurrentSlide())`);
      check(s.h === 3, 'lands on the new slide, after the one it was added from', JSON.stringify(s));
      check(s.draft === 'offerings' && s.texts > 0, 'the section and its texts are marked data-draft', JSON.stringify(s));
      await srWait(c, `r.querySelector('.bar button[data-ext="umage-drafts"]')`, { tries: 20 });
      check(await sr(c, `/draft/.test(r.querySelector('.bar button[data-ext="umage-drafts"]')?.textContent || '')`), 'the bar flags the drafts');
      const n = await notes();
      const mine = n.find(x => /New “offerings” slide/.test(x.body));
      check(mine && mine.page === `/${DECK}#slide-4` && mine.whole, 'a note on the new slide asks for its copy', JSON.stringify(n.map(x => [x.page, x.body.slice(0, 40)])));
      check(mine && mine.body.startsWith('Three ways we deploy.'), '…opening with what the person asked for');
      check(await ev(c, `window.umageRedline.notes('page').length`) === 1, 'Redline shows it on the new slide');
      check(await misses(c) === 0, 'the file still aligns after the insert');
      // A partial's ../shared/ paths are rewritten for where the deck sits.
      await key(c, '+');
      await srWait(c, `r.querySelectorAll('.umx-modal[data-kind=add] .umx-row[data-i]').length > 3`, { tries: 50 });
      await type(c, 'picture');
      await sleep(300);
      await key(c, 'Enter');
      await sleep(300);
      await reloading(c, () => sr(c, `r.querySelector('[data-add=go]').click()`));
      check(/src="\.\.\/\.\.\/shared\/placeholders\//.test(read()) && !/src="\.\.\/shared\//.test(read()), 'its ../shared/ paths are rewritten for the deck’s depth');
      check(await ev(c, `[...Reveal.getCurrentSlide().querySelectorAll('img')].every(i => i.complete && i.naturalWidth > 0)`), '…and its images load');
      // On the outro, the new slide goes in front of it.
      await ev(c, `Reveal.slide(Reveal.getHorizontalSlides().length - 1)`);
      await sleep(600);
      await key(c, '+');
      await srWait(c, `r.querySelectorAll('.umx-modal[data-kind=add] .umx-row[data-i]').length > 3`, { tries: 50 });
      check(/outro stays last/.test(await sr(c, `r.querySelector('.umx-add-where').textContent`)), 'on the outro, it goes in front of it');
      await type(c, 'catchphrase');
      await sleep(300);
      await key(c, 'Enter');
      await sleep(300);
      await reloading(c, () => sr(c, `r.querySelector('[data-add=go]').click()`));
      check(await ev(c, `Reveal.getSlides().pop().classList.contains('slide-outro')`), 'the outro is still last');
    },

    // Settings: skip leaves the slide in the file, show-again brings it back.
    async skip(c) {
      reset();
      await open(c, 3, ',');
      await sheetUp(c);
      const total = await ev(c, `Reveal.getTotalSlides()`);
      await reloading(c, () => press(c, 'skip', 'hidden'));
      check(/<section data-visibility="hidden">\s*<h2>Doomed slide/.test(read()), 'data-visibility="hidden" written on the section');
      check(await ev(c, `Reveal.getTotalSlides()`) === total - 1, 'the deck has one slide fewer');
      check(await misses(c) === 0, 'alignment steps over the hidden slide');
      if (!await sr(c, `!!r.querySelector('.umx-sheet:not([hidden])')`)) await key(c, ',');
      await sheetUp(c);
      await srWait(c, `r.querySelector('.umx-skipped')`, { tries: 30 });
      check((await sr(c, `(r.querySelector('.umx-skipped') || {}).textContent || ''`)).includes('Doomed slide'), 'the sheet lists it under Skipped slides');
      await reloading(c, () => press(c, 'unskip', '0'));
      check(!read().includes('data-visibility'), 'shown again');
      // The title card and the outro cannot be skipped.
      await ev(c, `Reveal.slide(0)`);
      await sleep(600);
      if (!await sr(c, `!!r.querySelector('.umx-sheet:not([hidden])')`)) { await key(c, ','); await sheetUp(c); }
      const was = read();
      await press(c, 'skip', 'hidden');
      await sleep(1200);
      check(read() === was, 'the title card cannot be skipped');
    },

    // Settings: the presentation timer, block lengths, speaker notes.
    async timer(c) {
      reset();
      await open(c, 1, ',');
      await sheetUp(c);
      await reloading(c, () => setInput(c, 'start', '09:00'));
      check(await sr(c, `!!r.querySelector('.umx-sheet:not([hidden])')`), 'the sheet comes back after the reload');
      await reloading(c, () => setInput(c, 'secDur', '20'));
      await ev(c, `Reveal.slide(3)`);
      await sleep(500);
      await reloading(c, () => setInput(c, 'secDur', '15'));
      check(/<body[^>]*data-presentation-start="09:00"/.test(read()), 'the planned start goes on <body>');
      check((read().match(/data-duration="(\d+)"/g) || []).join() === 'data-duration="20",data-duration="15"', 'block lengths go on their sections');
      const sched = JSON.parse(await ev(c, `JSON.stringify(umageSchedule().map(b => [b.fromText, b.endText]))`));
      check(JSON.stringify(sched) === '[["09:00","09:20"],["09:20","09:35"]]', 'umageSchedule counts the running order from the start', JSON.stringify(sched));
      check(await sr(c, `r.querySelectorAll('.umx-order tr[data-go]').length`) === 2, 'the sheet shows the running order');
      await sr(c, `r.querySelector('.umx-notes-ta').value = 'Open with the loop.\\n\\n- spec\\n- code & review'`);
      await reloading(c, () => press(c, 'notesSave'));
      check(/<aside class="notes">[\s\S]*Open with the loop\.[\s\S]*<li>code &amp; review<\/li>[\s\S]*<\/aside>/.test(read()), 'speaker notes written as <aside class="notes">');
      check(await sr(c, `r.querySelector('.umx-notes-ta').value`) === 'Open with the loop.\n\n- spec\n- code & review', '…and read back the same');
      await reloading(c, () => press(c, 'timer', 'true'));
      check(/id="schedule-timer"/.test(read()), 'the timer goes in');
      await reloading(c, () => press(c, 'timer', 'false'));
      check(!/schedule-timer/.test(read()), '…and comes out again, comment and all');
      check(await misses(c) === 0, 'the file still aligns');
    },

    // Settings: a deck without the notes plugin gets it from the vendored reveal.
    async speaker(c) {
      reset();
      fs.writeFileSync(deckFile, read()
        .replace(/<!-- Speaker view[\s\S]*?-->\s*<script src="[^"]*notes\.js"><\/script>\s*/, '')
        .replace(/\s*plugins: \[ RevealNotes \],/, ''));
      check(!/notes\.js|RevealNotes/.test(read()), 'the fixture starts without the speaker view');
      await open(c, 1, ',');
      await srWait(c, `r.querySelector('.umx-sheet [data-set="speakerOn"]')`, { tries: 50 });
      await reloading(c, () => press(c, 'speakerOn'));
      check(/<script src="\.\.\/\.\.\/shared\/vendor\/reveal\/reveal\.js"><\/script>\s*<!-- Speaker view[\s\S]*?-->\s*<script src="\.\.\/\.\.\/shared\/vendor\/reveal\/notes\.js"><\/script>/.test(read()), 'notes.js goes in beside reveal.js, from shared/vendor/reveal/');
      check(/plugins:\s*\[\s*RevealNotes\s*\]/.test(read()), '…and RevealNotes into plugins');
      await waitFor(c, `typeof RevealNotes !== 'undefined' && Reveal.hasPlugin('notes')`, { tries: 50 });
      check(await ev(c, `Reveal.hasPlugin('notes')`), 'the reloaded deck has the notes plugin');
      check(await misses(c) === 0, 'the file still aligns');
    },

    // Backup: the slide moves behind the outro, uncounted — and back.
    async backup(c) {
      reset();
      await open(c, 3, ',');
      await sheetUp(c);
      const total = await ev(c, `Reveal.getTotalSlides()`);
      await reloading(c, () => press(c, 'skip', 'uncounted'));
      const src = read();
      check(/<section data-visibility="uncounted">\s*<h2>Doomed slide/.test(src), 'data-visibility="uncounted" written on the section');
      check(src.indexOf('slide-outro') < src.indexOf('Doomed slide'), 'the slide moved behind the outro');
      check(await ev(c, `Reveal.getTotalSlides()`) === total - 1, 'the talk counts one slide fewer');
      check(await ev(c, `Reveal.getSlides().pop().classList.contains('slide-outro')`), 'the outro is still the last counted slide');
      check(await ev(c, `Reveal.getIndices().h`) === 5, 'lands on the backup');
      check(await misses(c) === 0, 'the file still aligns');
      check(JSON.stringify(await ev(c, `Reveal.getConfig().slideNumber(Reveal.getCurrentSlide())`)) === '["6 · backup"]', 'the speaker-view number says backup');
      await sheetUp(c);
      await reloading(c, () => press(c, 'skip', ''));
      const back = read();
      check(!back.includes('data-visibility') && back.indexOf('Doomed slide') < back.indexOf('slide-outro'), 'Shown moves it back in front of the outro');
      await ev(c, `Reveal.slide(0)`);
      await sleep(600);
      await sheetUp(c);
      const was = read();   // the title card cannot be a backup
      await press(c, 'skip', 'uncounted');
      await sleep(1200);
      check(read() === was, 'the title card cannot be a backup');
    },

    // Reveal's own features, switched on by the runtime: the speaker view's
    // number and pacing, zoom, kiosk — and the sheet's toggles for them.
    async present(c) {
      reset();
      fs.writeFileSync(deckFile, read()
        .replace('<body', '<body data-presentation-start="09:00"')
        .replace('<section id="intro">', '<section id="intro" data-duration="10">')
        .replace(/<section>(\s*<h2>Doomed slide)/, '<section data-duration="5">$1'));
      await open(c, 1, null);
      const t = await ev(c, `Reveal.getSlides().map(s => s.getAttribute('data-timing'))`);
      check(JSON.stringify(t) === JSON.stringify([null, '300', '300', '75', '75', '75', '75']), 'block minutes are shared out as data-timing', JSON.stringify(t));
      check(await ev(c, `Reveal.getConfig().defaultTiming === 0`), 'the speaker view is told to pace');
      check(!read().includes('data-timing'), '…without touching the file');
      check(await ev(c, `Reveal.getConfig().showSlideNumber === 'speaker' && getComputedStyle(document.querySelector('.slide-number')).display === 'none'`), 'the room sees no slide number');
      // The sheet still says what the markup says.
      await key(c, ',');
      await sheetUp(c);
      check(await sr(c, `r.querySelector('.umx-sheet [data-set="slideNumber"][data-val="false"]').classList.contains('on')`), 'the settings sheet shows the markup’s slide number (off)');
      // Zoom: Alt+click in, Esc out — without opening the overview; held off while reviewing.
      await ev(c, `window.umageRedline.close()`);
      await sleep(400);
      await waitFor(c, `Reveal.hasPlugin('zoom')`, { tries: 50 });
      check(await ev(c, `Reveal.hasPlugin('zoom')`), 'the zoom plugin is loaded without the deck naming it');
      // reveal's zoom takes Ctrl+click on Linux (Alt+click moves windows there), Alt+click elsewhere. CDP: Alt 1, Ctrl 2.
      const zoomMod = await ev(c, `/Linux/.test(navigator.platform)`) ? 2 : 1;
      const altClick = async () => { for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, x: 700, y: 400, button: 'left', clickCount: 1, modifiers: zoomMod }); };
      await altClick();
      await sleep(300);
      check(await ev(c, `document.documentElement.classList.contains('zoomed')`), 'Alt+click zooms');
      await key(c, 'Escape');
      await sleep(400);
      check(await ev(c, `!document.documentElement.classList.contains('zoomed') && !Reveal.isOverview()`), 'Esc zooms out and does not open the overview');
      await ev(c, `window.umageRedline.open()`);
      await sleep(300);
      await altClick();
      await sleep(300);
      check(await ev(c, `!document.documentElement.classList.contains('zoomed')`), 'Alt+click does not zoom while Redline is open');
      // The speaker window's frames show the number.
      await c.send('Page.navigate', { url: `${origin}/${DECK}/?receiver#/2` });
      await sleep(600);
      await ready(c);
      await sleep(500);
      check(await ev(c, `document.documentElement.classList.contains('speaker-frame') && getComputedStyle(document.querySelector('.slide-number')).display === 'block'`), 'the speaker window’s frame shows the number');
      check((await ev(c, `document.querySelector('.slide-number').textContent`)).replace(/\s/g, '') === '3/6', 'in the review numbering, over the talk', await ev(c, `document.querySelector('.slide-number').textContent`));
      // Arrows, progress bar and slide number: the sheet's toggles show on screen.
      await open(c, 2, ',');
      await sheetUp(c);
      const shown = sel => ev(c, `(() => { const e = document.querySelector('.reveal ${sel}'); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; })()`);
      check(!await shown('.controls') && !await shown('.progress') && !await shown('.slide-number'), 'off in the markup, none of the three shows');
      for (const set of ['controls', 'progress', 'slideNumber']) { await sheetUp(c); await reloading(c, () => press(c, set, 'true')); }
      check(/controls:\s*true/.test(read()) && /progress:\s*true/.test(read()) && /slideNumber:\s*true/.test(read()), 'the toggles write the markup');
      await ev(c, `window.umageRedline.close()`);
      await sleep(600);
      check(await shown('.controls .navigate-right'), 'Arrows on shows the arrows');
      check(await shown('.progress'), 'Progress bar on shows the bar');
      check(await shown('.slide-number') && (await ev(c, `document.querySelector('.slide-number').textContent`)).replace(/\s/g, '') === '3/6', 'Slide number on shows it to the room, in the review numbering', await ev(c, `document.querySelector('.slide-number').textContent`));
      check(await ev(c, `(() => { const a = document.querySelector('.controls .navigate-left').getBoundingClientRect(), n = document.querySelector('.slide-number').getBoundingClientRect(); return n.right <= a.left || n.bottom <= a.top; })()`), 'the number does not sit on the arrows');
      // Kiosk: data-kiosk advances on its own, holds while Redline is open, and
      // goes round past the backups. The setting writes the attribute.
      reset();
      const outroAt = read().indexOf('    <section class="slide-outro"');
      const endOutro = read().indexOf('</section>', outroAt) + '</section>'.length;
      fs.writeFileSync(deckFile, read().slice(0, endOutro) + '\n\n    <section data-visibility="uncounted"><h2>Backup</h2></section>' + read().slice(endOutro));
      fs.writeFileSync(deckFile, read().replace(/(<html\b[^>]*)>/, '$1 data-kiosk="1">'));
      await open(c, 0, null);
      check(await ev(c, `Reveal.getConfig().autoSlide === 1000 && Reveal.getConfig().loop`), 'data-kiosk sets autoSlide and loop');
      await sleep(2600);
      check(await ev(c, `Reveal.getIndices().h >= 2`), 'the deck advances by itself', await ev(c, `Reveal.getIndices().h`));
      await ev(c, `Reveal.slide(5)`);
      await sleep(1800);
      check(await ev(c, `Reveal.getIndices().h <= 1`), 'from the outro it goes round, past the backup', await ev(c, `Reveal.getIndices().h`));
      await key(c, ',');
      await sheetUp(c);
      const h0 = await ev(c, `Reveal.getIndices().h`);
      await sleep(2500);
      check(await ev(c, `Reveal.getIndices().h`) === h0, 'it holds still while Redline is open');
      await reloading(c, () => setInput(c, 'kiosk', ''));
      check(!read().includes('data-kiosk'), 'emptying the Kiosk setting removes data-kiosk');
    },

    // Settings: the theme writes data-brand AND the one <link>, and undoes both.
    async brand(c) {
      reset();
      // A second theme, made the way a project makes one: a copy of the default, changed.
      const themes = path.join(dir, 'shared', 'themes');
      fs.rmSync(path.join(themes, 'alt'), { recursive: true, force: true });
      copyDir(path.join(themes, 'default'), path.join(themes, 'alt'));
      const altCss = path.join(themes, 'alt', 'theme.css');
      fs.writeFileSync(altCss, fs.readFileSync(altCss, 'utf8')
        .replace('THEME: Default —', 'THEME: Alt —')
        .replace(/--font-sans: "IBM Plex Sans"/, '--font-sans: "Georgia"'));
      const was = read();
      await open(c, 2, ',');
      await srWait(c, `r.querySelector('.umx-sheet [data-set="brand"][data-val="alt"]')`, { tries: 50 });
      check(await sr(c, `!!r.querySelector('.umx-sheet [data-set="brand"][data-val="default"].on')`), 'the sheet lists the themes, the default on');
      await reloading(c, () => press(c, 'brand', 'alt'));
      check(/<html[^>]*\sdata-brand="alt"/.test(read()), 'data-brand="alt" goes on <html>');
      check(/shared\/styles\.css">\s*<link rel="stylesheet" href="(\.\.\/)+shared\/themes\/alt\/theme\.css">/.test(read()), '…and its stylesheet right after styles.css');
      check(/Georgia/.test(await ev(c, `getComputedStyle(document.documentElement).getPropertyValue('--font-sans')`)), 'the theme applies (Georgia)');
      check(/themes\/alt\/mark-/.test(await ev(c, `getComputedStyle(document.querySelector('.reveal .slides'), '::after').backgroundImage`)), 'the corner mark is the theme’s own picture');
      check(await misses(c) === 0, 'the file still aligns');
      await srWait(c, `r.querySelector('.umx-sheet [data-set="brand"][data-val="default"]')`, { tries: 50 });
      await reloading(c, () => press(c, 'brand', 'default'));
      check(read() === was, 'back to the default leaves the file exactly as it was');
      fs.rmSync(path.join(themes, 'alt'), { recursive: true, force: true });
    },

    // Settings: the format writes data-format, the deck becomes stacked A4
    // pages, + Slide offers the page layouts, and back to a deck is byte-identical.
    async format(c) {
      reset();
      const was = read();
      await open(c, 1, '+');
      await srWait(c, `r.querySelectorAll('.umx-modal[data-kind=add] .umx-row[data-i]').length > 3`, { tries: 50 });
      await type(c, 'page-article');
      await sleep(300);
      check(await sr(c, `r.querySelectorAll('.umx-modal[data-kind=add] .umx-row[data-i]').length`) === 0, 'a 16:9 deck is not offered page layouts');
      await key(c, 'Escape');
      await open(c, 1, ',');
      await srWait(c, `r.querySelector('.umx-sheet [data-set="format"]')`, { tries: 50 });
      check(await sr(c, `r.querySelector('.umx-sheet [data-set="format"]').value`) === 'deck', 'the sheet shows the deck format');
      await reloading(c, () => setInput(c, 'format', 'a4'));
      check(/<html[^>]*\sdata-format="a4"/.test(read()), 'data-format="a4" goes on <html>');
      const st = await ev(c, `(() => { const s = Reveal.getSlides(); return {
        paged: document.documentElement.classList.contains('paged-pages'), h: Reveal.getConfig().height,
        ys: new Set(s.map(x => Math.round(x.getBoundingClientRect().top))).size, n: s.length,
        folios: document.querySelectorAll('.page-folio').length }; })()`);
      check(st.paged && st.h === 1810, 'the deck reloads as A4 pages', JSON.stringify(st));
      check(st.ys === st.n, 'every page is laid out, one below the other', JSON.stringify(st));
      check(st.folios === st.n - 2, 'every page but the two anchors carries a folio', JSON.stringify(st));
      check(await misses(c) === 0, 'the file still aligns');
      // Notes on a page further down are keyed to THAT page.
      await ev(c, `window.umageRedline.close()`);
      await ev(c, `Reveal.slide(2)`);
      await sleep(600);
      check(await ev(c, `Reveal.getIndices().h`) === 2, 'navigating keeps Reveal on the page scrolled to');
      check(await ev(c, `window.umageRedline.page()`) === `/${DECK}#slide-3`, 'notes on page 3 are keyed to page 3', await ev(c, `window.umageRedline.page()`));
      await key(c, '+');
      await srWait(c, `r.querySelectorAll('.umx-modal[data-kind=add] .umx-row[data-i]').length > 3`, { tries: 50 });
      check(/^page-/.test(await sr(c, `(r.querySelector('.umx-modal[data-kind=add] .umx-row[data-i] b') || {}).textContent || ''`)), '+ Slide lists the page layouts first');
      await key(c, 'Escape');
      await open(c, 1, ',');
      await srWait(c, `r.querySelector('.umx-sheet [data-set="format"]')`, { tries: 50 });
      await reloading(c, () => setInput(c, 'format', 'deck'));
      check(read() === was, 'back to a presentation leaves the file exactly as it was');
      check(!await ev(c, `document.documentElement.classList.contains('paged')`), 'and the deck is a deck again');
    },

    // D: every deck, minus the ignore list; hide writes the list; picking one goes there.
    async switcher(c) {
      reset();
      await open(c, 1, 'd');
      await srWait(c, `r.querySelectorAll('.umx-modal[data-kind=decks] .umx-row[data-i]').length >= 2`, { tries: 30 });
      const rows = await sr(c, `[...r.querySelectorAll('.umx-modal .umx-row small')].map(x => x.textContent)`);
      check(rows.some(r => r.includes('other-deck')) && rows.some(r => r.includes('fixture-deck')), 'lists both decks', rows.join(' · '));
      check(!rows.some(r => /shared|tools|screenshots/.test(r)), 'leaves out ignored folders and galleries');
      await type(c, 'fixture');
      await sleep(300);
      await sr(c, `r.querySelector('.umx-modal .umx-row button[data-hide]').click()`);
      await sleep(800);
      const ignore = JSON.parse(fs.readFileSync(path.join(dir, 'switcher-ignore.json'), 'utf8'));
      check(ignore.some(p => p.startsWith(DECK)), 'hide appends to switcher-ignore.json', JSON.stringify(ignore));
      await sr(c, `(() => { const i = r.querySelector('.umx-modal input'); i.value = 'other'; i.dispatchEvent(new Event('input')); i.focus(); })()`);
      await sleep(300);
      await key(c, 'Enter');
      await sleep(1200);
      await ready(c);
      check(/^\/other-deck\/(index\.html)?$/.test(await ev(c, `location.pathname`)), 'navigates to the picked deck', await ev(c, `location.pathname`));
    },

    // The bar's live checks, and Preview.
    async flags(c) {
      reset();
      await open(c, 1, 'e');
      await ev(c, `(() => { const d = document.createElement('div'); d.id = '__tall'; d.style.height = '900px'; Reveal.getCurrentSlide().appendChild(d); })()`);
      await sleep(1400);
      check(await sr(c, `/px/.test(r.querySelector('.bar button[data-ext="umage-fold"]')?.textContent || '')`), 'flags content past the fold');
      await ev(c, `document.getElementById('__tall').remove()`);
      await sleep(1400);
      check(await sr(c, `!r.querySelector('.bar button[data-ext="umage-fold"]')`), '…and clears when it fits again');
      await ev(c, `window.__replays = 0; document.querySelector('.reveal').addEventListener('slidechanged', () => window.__replays++)`);
      await sr(c, `r.querySelector('.bar button[data-ext="umage-deck"]').click()`);
      await srWait(c, `r.querySelector('.xbar button[data-ext="umage-preview"]')`, { tries: 20 });
      await sr(c, `r.querySelector('.xbar button[data-ext="umage-preview"]').click()`);
      await sleep(900);
      check(await ev(c, `window.__replays > 0 && !window.umageRedline.isOpen() && !document.documentElement.classList.contains('umage-reviewing')`), 'Preview steps the overlay aside and replays the slide');
      if (await ev(c, `!!document.fullscreenElement`)) {
        await ev(c, `document.exitFullscreen()`);
        await sleep(700);
        check(await ev(c, `window.umageRedline.isOpen()`), 'leaving full screen brings Redline back');
      }
    },

    // A built fragment leaves with its slide: Reveal's `transition: all` once
    // kept it visible 200ms after the rest of the slide had gone.
    async leave(c) {
      reset();
      await c.send('Page.navigate', { url: `${origin}/_studio/hello` });
      await sleep(300);
      await c.send('Page.navigate', { url: `${origin}/${DECK}/?present#/1` });
      await sleep(600);
      await ready(c);
      await ev(c, `(() => { const p = document.createElement('p'); p.className = 'fragment'; p.id = '__frag'; p.textContent = 'Built';
        Reveal.getCurrentSlide().appendChild(p); Reveal.sync(); Reveal.nextFragment(); })()`);
      await sleep(900);
      check(await ev(c, `getComputedStyle(document.getElementById('__frag')).visibility === 'visible'`), 'the fragment is shown');
      const after = await ev(c, `(async () => { Reveal.next(); await new Promise(r => setTimeout(r, 40));
        return getComputedStyle(document.getElementById('__frag')).visibility; })()`);
      check(after === 'hidden', 'a shown fragment is hidden with its slide, not 200ms later', after);
    },

    // T pins the surface for the whole deck: a slide with a data-theme of its
    // own follows the pin (it kept its own ink: white on paper), and has its
    // own surface back when T returns to the deck default.
    async surface(c) {
      reset();
      await c.send('Page.navigate', { url: `${origin}/_studio/hello` });
      await sleep(300);
      await ev(c, `try { sessionStorage.clear(); } catch (e) {}`);
      await c.send('Page.navigate', { url: `${origin}/${DECK}/?present#/1` });
      await sleep(600);
      await ready(c);
      const deck = await ev(c, `document.documentElement.dataset.theme`);
      const other = deck === 'dark' ? 'light' : 'dark';
      await ev(c, `(() => { Reveal.getCurrentSlide().setAttribute('data-theme', '${other}'); Reveal.slide(0); Reveal.slide(1); })()`);
      await sleep(500);
      const look = () => ev(c, `(() => { const s = Reveal.getCurrentSlide(), r = document.documentElement;
        return { root: r.dataset.theme, own: s.getAttribute('data-theme'), same: getComputedStyle(s).getPropertyValue('--ink').trim() === getComputedStyle(r).getPropertyValue('--ink').trim() }; })()`);
      check((await look()).root === other, 'a slide against the grain sets the surface', await look());
      for (let i = 0; i < (deck === 'light' ? 1 : 2); i++) { await key(c, 't'); await sleep(250); }
      let l = await look();
      check(l.root === deck && l.own === deck && l.same, `T on ${deck}: the slide against the grain follows, its ink the deck's`, l);
      for (let i = 0; i < (deck === 'light' ? 2 : 1); i++) { await key(c, 't'); await sleep(250); }
      l = await look();
      check(l.root === other && l.own === other, 'back to the deck default: the slide has its own surface again', l);
    },

    // The studio runs the Node tools: screenshots of this slide, and (--pdf) the PDF.
    async jobs(c) {
      reset();
      await open(c, 1, ',');
      await sheetUp(c);
      await press(c, 'runShot');
      check(await srWait(c, `r.querySelector('.umx-sheet-job a')`, { tries: 300 }), 'the Screenshots job finishes with an open link');
      const shots = path.join(dir, DECK, 'screenshots');
      check(['02-dark.png', '02-light.png', 'index.html'].every(f => fs.existsSync(path.join(shots, f))), 'this slide on both surfaces, plus the gallery',
        fs.existsSync(shots) ? fs.readdirSync(shots).join(', ') : 'no folder');
      check(await sr(c, `r.querySelector('.umx-sheet-job a').getAttribute('href')`) === `/${DECK}/screenshots/index.html`, 'the link opens the gallery');
      check(await sr(c, `!!r.querySelector('.umx-sheet:not([hidden])')`), 'the page did not reload under it');
      // Zip: the package folder and package.zip, from Settings; the page must not reload on the zip.
      await press(c, 'runZip');
      check(await srWait(c, `/Zip ready/.test((r.querySelector('.umx-sheet-job') || {}).textContent || '')`, { tries: 900 }), 'the Zip job finishes',
        await sr(c, `(r.querySelector('.umx-sheet-job') || {}).textContent`));
      check(fs.existsSync(path.join(dir, DECK, 'package.zip')) && fs.existsSync(path.join(dir, DECK, 'package', 'index.html')), 'Zip writes package/ and package.zip');
      check(await sr(c, `(r.querySelector('.umx-sheet-job a') || {}).getAttribute && r.querySelector('.umx-sheet-job a').getAttribute('href')`) === `/${DECK}/package.zip`, 'its link is the zip');
      check(await sr(c, `!!r.querySelector('.umx-sheet:not([hidden])')`), 'the page did not reload on the zip');
      if (!flag('pdf')) return;
      await press(c, 'runPdf');
      check(await srWait(c, `/PDF ready/.test((r.querySelector('.umx-sheet-job') || {}).textContent || '')`, { tries: 600 }), 'the PDF job finishes');
      check(fs.existsSync(path.join(dir, DECK, 'fixture-deck.pdf')), 'the PDF is next to the deck');
    },
  };
}

/* Every deck in the real repo, read-only: elements as parsed pair one to one with source start tags. */
async function alignSweep() {
  const REPO = SWEEP;
  const own = await serveStatic(REPO);
  const pages = [];
  let ignore = [];
  try { ignore = JSON.parse(fs.readFileSync(path.join(REPO, 'switcher-ignore.json'), 'utf8')); } catch (e) { /* none */ }
  (function walk(rel) {
    for (const e of fs.readdirSync(path.join(REPO, rel || '.'), { withFileTypes: true })) {
      if (e.name.startsWith('.') || ['node_modules', 'package', 'screenshots'].includes(e.name)) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (!['shared', 'tools', 'docs', 'print-templates', 'test', 'bin', 'skills'].includes(r)) walk(r); }
      else if (/\.html$/.test(e.name) && rel && !ignore.some(p => p.endsWith('/') ? r.startsWith(p) : r === p)) {
        if (/shared\/scripts\.js/.test(fs.readFileSync(path.join(REPO, r), 'utf8'))) pages.push(r);
      }
    }
  })('');
  try {
    await withChrome(own.origin + '/', async c => {
      for (const p of pages) {
        current = { name: 'align ' + p, checks: [], failed: false };
        results.push(current);
        try {
          await c.send('Page.navigate', { url: `${own.origin}/${p}` });
          await sleep(500);
          if (!await waitFor(c, `typeof Reveal !== 'undefined' && Reveal.isReady() && !!window.umageReview`, { tries: 75 })) { check(false, 'deck became ready'); continue; }
          const depth = p.split('/').length - 1;
          const r = await ev(c, `(async () => {
            const m = await import('${'../'.repeat(depth)}shared/redline/source.js');
            const a = m.align(await (await fetch(location.pathname, { cache: 'no-store' })).text());
            if (!a) return null;
            let wrong = 0;
            for (const [el, k] of a.map) if (a.tokens[k].name !== el.localName.toLowerCase()) wrong++;
            return { els: window.umageReview.srcEls.length, miss: a.miss, wrong };
          })()`);
          check(r && r.miss === 0 && r.wrong === 0, `${r ? r.els : '?'} elements line up with the source`, JSON.stringify(r));
        } catch (err) { check(false, 'threw', err.message); }
      }
    }, { width: 1400, height: 800 });
  } finally { await own.close(); }
}

// ---------------------------------------------------------------- run
async function main() {
  const found = findRedline();
  if (!found.file) {
    console.error(`The deck tools run in Redline, and no built Redline checkout was found (looked for ${found.tried.join(', ')}).\n`
      + 'Clone github.com/umage-ai/redline beside this repo and build it (npm install && npm run build), or set REDLINE_DIR.');
    process.exit(1);
  }
  const dir = buildScratch();
  const studio = await startStudio(dir, 8700 + Math.floor(Math.random() * 200), [], found.dir);
  const env = { dir, origin: studio.origin, redlineDir: found.dir, studioOutput: studio.output };
  const all = groups(env);
  const names = Object.keys(all).filter(n => !ONLY || ONLY.includes(n));
  const t0 = Date.now();
  try {
    for (const n of ['cli', 'design', 'publish', 'handover', 'studio'].filter(x => names.includes(x))) {
      current = { name: n, checks: [], failed: false }; results.push(current);
      process.stdout.write(`  ${n}…`);
      try { await all[n](); } catch (err) { check(false, 'threw', err.stack); }
      process.stdout.write(current.failed ? ' FAIL\n' : ' ok\n');
    }
    const browserGroups = names.filter(n => !['studio', 'cli', 'design', 'publish', 'handover'].includes(n));
    if (browserGroups.length) {
      await withChrome(env.origin + '/', async c => {
        await c.send('Page.enable');
        for (const n of browserGroups) {
          current = { name: n, checks: [], failed: false }; results.push(current);
          process.stdout.write(`  ${n}…`);
          try { await all[n](c); } catch (err) { check(false, 'threw', err.message); }
          process.stdout.write(current.failed ? ' FAIL\n' : ' ok\n');
        }
      }, { width: 1600, height: 900 });
    }
    if ((!ONLY || ONLY.includes('align')) && !flag('quick')) { process.stdout.write('  align (every deck in the repo)…\n'); await alignSweep(); }
  } finally {
    await studio.stop();
    if (!flag('keep')) try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { console.warn('could not remove', dir, e.code); }
    else console.log('scratch repo kept at', dir);
  }

  let fails = 0, passes = 0;
  for (const g of results) {
    const real = g.checks.filter(x => x.what);
    passes += real.filter(x => x.ok).length;
    const bad = real.filter(x => !x.ok);
    fails += bad.length;
    if (bad.length) {
      console.log(`\n✗ ${g.name}`);
      for (const x of bad) console.log(`    ✗ ${x.what}${x.detail !== undefined ? ` — ${String(x.detail).slice(0, 400)}` : ''}`);
    }
  }
  console.log(`\n${passes} passed, ${fails} failed · ${results.length} groups · ${Math.round((Date.now() - t0) / 1000)}s`);
  process.exit(fails ? 1 : 0);
}

main().catch(err => { console.error(err); process.exit(1); });
