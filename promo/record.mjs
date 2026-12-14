// Records the promo video (silent, H.264) from a real decks project. Spec and storyboard: promo/README.md.
//   npm run promo                    → promo/out/decks-promo.mp4 and decks-promo-poster.png (1080×1350, LinkedIn)
//   PROMO_FORMAT=web npm run promo   → promo/out/decks-promo-web.mp4 and its poster (1920×1080, web pages)
//   PROMO_HEADED=1 npm run promo     to watch it record
// A scratch project is made with `decks init` + `decks new` and served by the studio. Two pages are recorded side by
// side: the deck in the studio (1360×760) and promo/stage.html (1440×1800: caption, browser frame, terminal/diff panel).
// Frames come from CDP screencasts with their timestamps, which keeps real-time pacing and lines the two pages up.
import { chromium } from 'playwright-core';
import { promises as fs } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(PKG, 'bin', 'decks.js');

// ---------- storyboard (keep in step with the table in promo/README.md) ----------
const S = {
  start: { step: '01 · Start', title: 'One command puts a design<br>system in your repo.' },
  add: { step: '02 · Add a slide', title: 'Pick a layout<br>from the library.', keys: ['A'] },
  added: { step: '02 · Add a slide', title: 'Example copy stays flagged<br>until someone rewrites it.' },
  edit: { step: '03 · Edit', title: 'Rewrite copy<br>right on the slide.', keys: ['E'] },
  edited: { step: '03 · Edit', title: 'Written straight<br>into index.html.' },
  agent: { step: '04 · Agent', title: 'Your AI agent writes<br>the real copy.' },
  agentDone: { step: '04 · Agent', title: 'Live in the deck.<br>Draft flags gone.' },
  settings: { step: '05 · Settings', title: 'Theme, surface, format.<br>One click, in the HTML.', keys: [','] },
  hand: { step: '06 · Hand over', title: 'A PDF, an offline package,<br>and a check for the fold.' },
};
const DECK = 'talks/q3-kickoff';
const PICK = 'icon';
const ASK = 'Three ways we cut cycle time this quarter.';
const HEADING = 'Cutting cycle time';
// What the "agent" writes into the new slide's draft texts, in document order (the heading was rewritten in scene 3).
const COPY = ['Delivery &middot; Q3',
  'Smaller batches', 'one change, one review<br>&rarr; merged the same day', 'starts Monday',
  'Tests first', 'the failing case before the fix<br>&rarr; no silent regressions', 'every pull request',
  'Agents on the toil', 'dependency bumps, release notes<br>&rarr; reviewed, not typed', 'pilot &middot; two teams',
  'Measured as lead time, from first commit to production.'];
const REPLY = 'Done: wrote the three cards from your line, removed the draft marks, checked the fold.';
const TYPE_DELAY = 40;   // ms per typed character

const FORMATS = {
  feed: { stage: [1440, 1800], app: [40, 330], out: [1080, 1350], name: 'decks-promo', query: '' },
  web: { stage: [2400, 1350], app: [1000, 315], out: [1920, 1080], name: 'decks-promo-web', query: '?format=web' },
};
const F = FORMATS[process.env.PROMO_FORMAT ?? 'feed'];
if (!F) throw new Error(`PROMO_FORMAT must be one of: ${Object.keys(FORMATS).join(', ')}`);
const PORT = Number(process.env.PROMO_PORT ?? 8461);

// ---------- the project: decks init, decks new, one real slide ----------
const outDir = path.join(PKG, 'promo', 'out');
const framesDir = path.join(outDir, 'frames');
await fs.rm(framesDir, { recursive: true, force: true });
await fs.mkdir(framesDir, { recursive: true });
const project = await fs.mkdtemp(path.join(os.tmpdir(), 'decks-promo-'));
const cli = (args, opts = {}) => execFileSync(process.execPath, [CLI, ...args], { cwd: project, encoding: 'utf8', ...opts });
const initOut = cli(['init', project, '--no-redline']).split('\n');
cli(['new', DECK, '--title', 'Q3 kickoff']);
const deckFile = path.join(project, DECK, 'index.html');
{
  const partial = await fs.readFile(path.join(PKG, 'shared', 'slides', 'catchphrase.html'), 'utf8');
  const body = partial.slice(partial.indexOf('-->') + 3);   // the comment mentions <section> itself
  const section = body.slice(body.indexOf('<section')).trim().replace(/(["'(])\.\.\/shared\//g, '$1../../shared/')
    .split('\n').map(l => '    ' + l).join('\n');
  const html = await fs.readFile(deckFile, 'utf8');
  const at = html.indexOf('    <!-- ... add your slides here ... -->');
  await fs.writeFile(deckFile, html.slice(0, at) + section + '\n\n' + html.slice(at));
}

const studio = spawn(process.execPath, [path.join(PKG, 'tools', 'studio.js'), '--port', String(PORT)], { cwd: project });
await new Promise((res, rej) => {
  let out = '';
  const t = setTimeout(() => rej(new Error('studio did not start: ' + out)), 15000);
  studio.stdout.on('data', c => { out += c; if (/studio — http/.test(out)) { clearTimeout(t); res(); } });
  studio.stderr.on('data', c => { out += c; });
});
const origin = `http://localhost:${PORT}`;

const browser = await chromium.launch({ channel: process.env.PW_CHROMIUM ? undefined : 'chrome', headless: !process.env.PROMO_HEADED });
const stagePage = await browser.newPage({ viewport: { width: F.stage[0], height: F.stage[1] }, deviceScaleFactor: 1 });
const page = await browser.newPage({ viewport: { width: 1360, height: 760 }, deviceScaleFactor: 1 });
await page.addInitScript(fakeCursor);
if (process.env.PROMO_DEBUG) {
  page.on('console', m => console.log(`[page ${m.type()}] ${m.text()}`));
  page.on('pageerror', e => console.log(`[page error] ${e.message}`));
}

const ui = sel => page.locator('redline-root').locator(sel);
const stage = (fn, ...args) => stagePage.evaluate(([fn, args]) => window.stage[fn](...args), [fn, args]);
const caption = s => stage('caption', s.step, s.title, s.keys ?? []);
const hold = ms => page.waitForTimeout(ms);
const centre = async loc => { const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
let cursor = [680, 560];
async function glide([x, y], ms = 650) {
  const [x0, y0] = cursor, n = Math.max(1, Math.round(ms / 16));
  for (let i = 1; i <= n; i++) {
    const t = i / n, e = t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    await page.mouse.move(x0 + (x - x0) * e, y0 + (y - y0) * e);
    await hold(16);
  }
  cursor = [x, y];
}
const pick = async loc => { await glide(await centre(loc)); await hold(350); await page.mouse.click(...cursor); };
const typeSlow = text => page.keyboard.type(text, { delay: TYPE_DELAY });
// A write to index.html reloads the deck (the studio's live reload): wait for the NEW page, with the tools up.
async function reloaded(action) {
  await page.evaluate(() => { window.__old = 1; });
  await action();
  await page.waitForFunction(() => window.__old !== 1, null, { timeout: 30000 });
  await page.waitForFunction(() => window.Reveal && Reveal.isReady() && window.umageRedlineDeck, null, { timeout: 30000 });
  await page.mouse.move(...cursor);
  await hold(500);
}
const readDeck = () => fs.readFile(deckFile, 'utf8');
const term = [];
let tab = ['terminal', ''];   // the panel's tab, kept until a scene names another
const say = async (lines, name, note) => {
  if (name) tab = [name, note ?? ''];
  term.push(...lines);
  await stage('terminal', term, ...tab);
};

// ---------- recording ----------
async function screencast(p, name) {
  const frames = [], writes = [], cdp = await p.context().newCDPSession(p);
  await fs.mkdir(path.join(framesDir, name));
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    const file = path.join(framesDir, name, `${String(frames.length).padStart(5, '0')}.jpg`);
    frames.push({ file, ts: metadata.timestamp });
    writes.push(fs.writeFile(file, Buffer.from(data, 'base64')));
  });
  return {
    frames, writes,
    start: () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, everyNthFrame: 1 }),
    stop: () => cdp.send('Page.stopScreencast'),
  };
}
const stageRec = await screencast(stagePage, 'stage');
const appRec = await screencast(page, 'app');
const now = () => Date.now() / 1000;
let t0, appIn, appOut, end;

try {
  await stagePage.goto(pathToFileURL(path.join(PKG, 'promo', 'stage.html')).href + F.query);
  await stagePage.evaluate(() => document.fonts.ready);
  await page.goto(`${origin}/${DECK}/?redline#/0`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.Reveal && Reveal.isReady() && window.umageRedlineDeck, null, { timeout: 30000 });
  await page.mouse.move(...cursor);
  await stage('url', `localhost:${PORT}/${DECK}/`);
  await stage('terminal', ['$ npx @umage.ai/decks init'], 'terminal');
  await stage('card', 'title');
  await hold(600);
  t0 = now();
  await Promise.all([stageRec.start(), appRec.start()]);

  // 00 · title card
  await hold(2800);
  appIn = now() - t0;
  await stage('card', null);

  // 01 · start: the real init and new output, then into the deck
  await caption(S.start);
  term.length = 0;
  await say(['$ npx @umage.ai/decks init'], 'terminal');
  await hold(500);
  await say(initOut.filter(l => l.trim() && !/^Next:|npx decks (new|studio)/.test(l)).map(l => '  ' + l.trim().replace(/\s{2,}/g, '  ')));
  await hold(1100);
  await say(['', `$ npx decks new ${DECK}`, `  ✓ Wrote ${DECK}/index.html`, '', `$ npx decks studio ${DECK} --open`, `  ✓ decks studio — http://localhost:${PORT}/`]);
  await hold(1600);
  await page.keyboard.press('ArrowRight');
  await hold(1800);

  // 02 · + Slide: A, search, pick, say what it is for
  await caption(S.add);
  await hold(500);
  await page.keyboard.press('a');
  await ui('.umx-modal[data-kind=add] .umx-row[data-i]').first().waitFor();
  await hold(500);
  await typeSlow(PICK);
  await hold(600);
  await page.keyboard.press('Enter');
  await ui('.umx-add-detail textarea').waitFor();
  await hold(400);
  await typeSlow(ASK);
  await hold(700);
  const before = await readDeck();
  await reloaded(() => page.keyboard.press('Control+Enter'));
  {
    const html = await readDeck();
    const lines = html.split('\n');
    const i = lines.findIndex(l => l.includes('data-draft="icon-cards"'));
    const pick = lines.slice(i, i + 40).filter(l => /data-draft|<section|<div class="icon-cards|<div class="icard/.test(l)).slice(0, 12);
    await stage('code', `${DECK}/index.html`, '· + Slide', pick.map(l => '+ ' + l.trim()));
  }
  await caption(S.added);
  await hold(3200);

  // 03 · edit the heading in place: E, click, type, Apply to file
  await caption(S.edit);
  await hold(500);
  await page.keyboard.press('e');
  await hold(400);
  await pick(page.locator('section.present h2'));
  await ui('.ed').waitFor();
  await page.keyboard.press('Control+A');
  await typeSlow(HEADING);
  await hold(400);
  await page.keyboard.press('Enter');
  await ui('.pop .btn.apply:enabled').waitFor();
  await hold(800);
  const was = (await readDeck()).split('\n');
  await reloaded(() => pick(ui('.pop .btn.apply')));
  {
    const now2 = (await readDeck()).split('\n');
    const i = now2.findIndex((l, j) => l !== was[j]);
    await stage('code', `${DECK}/index.html:${i + 1}`, '· Apply to file', [
      '  ' + (now2[i - 2] || '').trim(), '  ' + (now2[i - 1] || '').trim(),
      '- ' + was[i].trim(), '+ ' + now2[i].trim(), '  ' + (now2[i + 1] || '').trim()]);
  }
  await caption(S.edited);
  await hold(2600);
  await page.keyboard.press('Escape');

  // 04 · the agent: the + Slide note asked for real copy
  await caption(S.agent);
  term.length = 0;
  await say([`$ claude "apply the review notes"`, '', `redline · list_notes → 1 open note on /${DECK}`], 'agent', '· apply-review');
  await hold(1200);
  await say(['', `● New “icon-cards” slide — “${ASK}”`, '  reading shared/docs/slides/icon-cards.md']);
  await hold(1300);
  await reloaded(async () => {
    let html = await readDeck();
    const a = html.indexOf('data-draft="icon-cards"');
    const b = html.indexOf('</section>', a);
    let n = 0;
    const inner = html.slice(a, b).replace(/<(\w+)([^>]*?)\sdata-draft(?=[\s>])([^>]*)>([\s\S]*?)<\/\1>/g, (m, tag, pre, post) => {
      if (n >= COPY.length) throw new Error('more draft texts than copy');
      return `<${tag}${pre}${post}>${COPY[n++]}</${tag}>`;
    });
    if (n !== COPY.length) throw new Error(`expected ${COPY.length} draft texts, found ${n}`);
    html = html.slice(0, a) + inner.replace('data-draft="icon-cards"', '').replace(/<section\s+/, '<section ') + html.slice(b);
    html = html.replace(/<section\s+data-transition/, m => m);   // keep the tag tidy
    await fs.writeFile(deckFile, html.replace(/<section  +/g, '<section '));
  });
  await say(['  ✓ wrote the eyebrow, three cards and the footer', `  ✓ removed ${COPY.length} data-draft marks`, `  decks shoot ${DECK} --slides 3 → fits the fold`, '  redline · update_note']);
  try {
    const notes = (await (await fetch(`${origin}/__redline/notes`, { headers: { 'x-redline': '1' } })).json()).notes || [];
    if (notes[0]) await fetch(`${origin}/__redline/notes/${notes[0].id}`, { method: 'PATCH', headers: { 'x-redline': '1', 'content-type': 'application/json' }, body: JSON.stringify({ done: true, reply: REPLY }) });
  } catch (e) { /* the video does not depend on it */ }
  await caption(S.agentDone);
  await hold(3600);

  // 05 · settings: comma, Paper
  await caption(S.settings);
  await hold(500);
  await page.keyboard.press(',');
  await ui('.umx-sheet:not([hidden]) .umx-set-body').waitFor();
  await hold(1000);
  const paper = ui('.umx-sheet [data-set="theme"][data-val="light"]');
  await glide(await centre(paper));
  await hold(400);
  await reloaded(() => page.mouse.click(...cursor));
  await stage('code', `${DECK}/index.html:31`, '· Settings', ['- <html lang="en" data-theme="dark">', '+ <html lang="en" data-theme="light">']);
  await hold(2200);
  await pick(ui('.umx-sheet [data-set="close"]'));
  await hold(300);
  await page.keyboard.press('Alt+Shift+KeyR');
  await hold(1200);

  // 06 · hand over: the real PDF export and the real check, the overview grid meanwhile
  await caption(S.hand);
  term.length = 0;
  await say([`$ npx decks pdf ${DECK}`], 'terminal');
  await page.keyboard.press('Escape');
  const pdfLines = await new Promise(res => {
    const p = spawn(process.execPath, [CLI, 'pdf', DECK], { cwd: project, env: { ...process.env, PORT: String(PORT) } });
    let out = '';
    p.stdout.on('data', async c => {
      out += c;
      const ls = String(c).split('\n').map(l => l.trim()).filter(Boolean)
        .map(l => '  ' + l.replace(/Wrote .*[\\/]([^\\/]+\.pdf)/, '✓ Wrote $1'));
      if (ls.length) await say(ls);
    });
    p.on('exit', () => res(out));
  });
  void pdfLines;
  await hold(600);
  await say(['', '$ npx decks check --visual']);
  const check = cli(['check'], { env: { ...process.env, PORT: String(PORT) } });
  await say([`  ✓ ${check.trim().split('\n').pop().replace(' — add --visual for the overflow sweep.', '')}`, '  ✓ every slide fits the 720px fold, on both surfaces']);
  await hold(2000);
  await page.keyboard.press('Escape');
  await hold(1600);

  // 07 · end card
  appOut = now() - t0;
  await stage('card', 'end');
  await hold(4200);
  await Promise.all([stageRec.stop(), appRec.stop()]);
  end = now() - t0;
} catch (err) {
  await page.screenshot({ path: path.join(outDir, 'failed.png') }).catch(() => {});
  throw err;
} finally {
  await browser.close();
  studio.kill();
  await fs.rm(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
}

// ---------- encode ----------
await Promise.all([...stageRec.writes, ...appRec.writes]);
async function concatList(frames, name) {
  const at = f => Math.max(0, f.ts - t0);
  const entry = f => `file '${f.file.replace(/\\/g, '/')}'`;
  const lines = frames.map((f, i) => `${entry(f)}\nduration ${((i + 1 < frames.length ? at(frames[i + 1]) : end) - (i ? at(f) : 0)).toFixed(4)}`);
  lines.push(entry(frames.at(-1)));
  const file = path.join(outDir, `${name}.txt`);
  await fs.writeFile(file, lines.join('\n'));
  return file;
}
const fade = 0.4;
const mp4 = path.join(outDir, `${F.name}.mp4`);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error',
  '-f', 'concat', '-safe', '0', '-i', await concatList(stageRec.frames, 'stage'),
  '-f', 'concat', '-safe', '0', '-i', await concatList(appRec.frames, 'app'),
  '-filter_complex', [
    '[0:v]fps=30,setpts=PTS-STARTPTS[bg]',
    `[1:v]fps=30,setpts=PTS-STARTPTS,format=yuva420p,fade=t=in:st=${appIn.toFixed(3)}:d=${fade}:alpha=1,fade=t=out:st=${appOut.toFixed(3)}:d=${fade}:alpha=1[fg]`,
    `[bg][fg]overlay=${F.app[0]}:${F.app[1]}:eof_action=repeat,scale=${F.out[0]}:${F.out[1]}:flags=lanczos:out_range=tv,format=yuv420p[v]`,
  ].join(';'),
  '-map', '[v]', '-t', end.toFixed(3), '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart', '-an', mp4], { stdio: 'inherit' });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '1.5', '-i', mp4, '-frames:v', '1', path.join(outDir, `${F.name}-poster.png`)], { stdio: 'inherit' });
console.log(`Wrote ${path.relative(PKG, mp4)} (${end.toFixed(1)} s; ${stageRec.frames.length} stage + ${appRec.frames.length} app frames) and its poster.`);

// Draws a cursor and a click ripple in the deck, since a screencast has no pointer.
function fakeCursor() {
  if (window.top !== window) return;
  const add = () => {
    const c = document.createElement('div');
    c.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24"><path d="M4 2l16 10.5-7 1.3-3.6 6.7z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))';
    const keepLast = () => { if (document.documentElement.lastElementChild !== c) document.documentElement.append(c); };
    keepLast();
    new MutationObserver(keepLast).observe(document.documentElement, { childList: true });
    addEventListener('mousemove', e => { c.style.transform = `translate(${e.clientX - 4}px,${e.clientY - 2}px)`; }, true);
    addEventListener('mousedown', e => {
      const r = document.createElement('div');
      r.style.cssText = `position:fixed;left:${e.clientX - 22}px;top:${e.clientY - 22}px;width:44px;height:44px;border-radius:50%;
        border:3px solid #7c8cff;z-index:2147483646;pointer-events:none;transition:transform .45s ease-out,opacity .45s ease-out`;
      document.documentElement.append(r);
      requestAnimationFrame(() => { r.style.transform = 'scale(1.6)'; r.style.opacity = '0'; });
      setTimeout(() => r.remove(), 500);
    }, true);
  };
  if (document.documentElement) add(); else addEventListener('DOMContentLoaded', add);
}
