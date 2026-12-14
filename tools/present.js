#!/usr/bin/env node
/* ============================================================
   decks — open a deck in a presenting window, for an online meeting
   ------------------------------------------------------------
     node tools/present.js <deck>                    → no frame, exactly 1280×720 (the viewer)
     node tools/present.js <deck> --window           → a 1280×720 Chrome app window, title bar and all
     node tools/present.js <deck> --window --edge    → the same in Edge
     node tools/present.js <deck> --size 1920x1080   → bigger
     node tools/present.js <deck> --fullscreen       → full screen in Chrome (or --edge)
     node tools/present.js <deck> --dry              → print the command only

   Frameless is the default, and without the viewer (npx decks viewer
   install) it falls back to the app window below, saying so. --frameless
   is still accepted; it is what happens anyway.

   Sharing a deck in Teams (Zoom, Meet…) runs smoothly when the shared thing
   is SMALL, PLAIN and NEVER THROTTLED. This launches the deck as a Chromium
   app window — no tabs, no address bar — on its own throwaway profile (no
   extensions, nothing from your everyday browser), with:

   · THE CONTENT EXACTLY THE SIZE ASKED FOR. --window-size is the OUTER size,
     frame included, so the frame is added on (measured on Windows 11 at a
     forced scale of 1, Chrome and Edge alike: 7px of invisible resize border
     each side and below, a 30px title bar — the meeting app captures
     1280×750, the deck's 1280×720 under the bar). And on
     Windows the device scale is pinned to 1, so a 1280×720 deck is 1280×720
     pixels the meeting app captures — not 1920×1080 on a 150% laptop, which
     costs the encoder more than twice the work for no gain on a viewer's
     720p tile. macOS keeps its Retina scale: forcing 1 there blurs the type.
   · NO THROTTLING. Chrome stops painting a window it thinks nobody can see —
     and a window behind Teams is exactly that, so the share freezes. The
     occlusion and background-throttling switches keep it rendering.
   · NO EDITOR, NO LIVE RELOAD. The deck opens from disk with ?present, which
     shared/scripts.js reads as "a live talk": E / C / K / + / A / D / comma stay
     slide keys, and a save in the repo cannot reload the slide under you.
     From disk, too, so stopping the studio mid-talk changes nothing.

   THE TITLE BAR. A Chromium app window draws its own, inside the window, so
   stripping the Windows caption leaves it there, and clipping it away with a
   window region leaves a dark band in the capture (both tried, Oct 2026).
   The only clean frameless capture is FULL SCREEN (--fullscreen, or F11 in
   the window): no frame at all, but the window is then the size of its
   monitor, and Chrome refuses to be resized while full screen. Best on a
   second screen. See docs/presenting-online.md.

   FRAMELESS (--frameless) is the way out of that trade: not Chrome but the
   viewer (tools/lib/viewer.js) — a borderless native window around the
   system's own web engine, on Windows, macOS and Linux, exactly the size
   asked for. Drag it by its top edge; Q closes it.

   The browser is detached: this exits as soon as the window is asked for.
   Run from the studio's settings sheet (comma → Present online), too.
   ============================================================ */

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const viewer = require('./lib/viewer');

const REPO = require('./lib/project').load().root;
const args = process.argv.slice(2);
const flag = n => args.includes('--' + n);
const opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const deckArg = args.find((a, i) => !a.startsWith('--') && !/^--(size|browser|slide)$/.test(args[i - 1] || ''));

const BROWSERS = {
  chrome: [
    process.env.CHROME,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ],
  edge: [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable',
  ],
};

// The app window's frame, added to the content size. Windows measured at a
// forced scale of 1; macOS is points (title bar only); Linux varies by window
// manager and gets the macOS guess.
const FRAME = process.platform === 'win32' ? { w: 14, h: 37 } : { w: 0, h: 28 };

function fail(msg) { console.error(msg); process.exit(1); }

function main() {
  if (!deckArg) fail('Usage: node tools/present.js <deck> [--window | --fullscreen] [--edge] [--size 1280x720] [--slide N] [--dry]');
  const rel = deckArg.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const file = /\.html?$/i.test(rel) ? path.join(REPO, rel) : path.join(REPO, rel, 'index.html');
  if (!fs.existsSync(file)) fail(`No deck at ${path.relative(REPO, file)}`);

  const m = /^(\d{3,4})x(\d{3,4})$/.exec(opt('size') || '1280x720');
  if (!m) fail('--size is WIDTHxHEIGHT, e.g. 1280x720 or 1920x1080');
  const [w, h] = [Number(m[1]), Number(m[2])];
  // "7" or "7.2", numbered as the editor numbers slides: 1-based, so #/6 or #/6/1.
  const slide = /^(\d+)(?:\.(\d+))?$/.exec(opt('slide') || '');
  const hash = slide ? `#/${Number(slide[1]) - 1}${slide[2] ? '/' + (Number(slide[2]) - 1) : ''}` : '';
  const url = pathToFileURL(file).href + '?present' + hash;

  /* Frameless (the default) when the viewer is here; otherwise the next best
     thing, said out loud: a Chrome/Edge app window, and failing that the
     default browser. --window and --fullscreen ask for the browser. */
  if (!flag('window') && !flag('fullscreen')) {
    const found = viewer.findBinary([REPO, process.cwd()]);
    if (found.exe) return frameless(found, file, w, h, hash);
    console.log(`The frameless viewer is not available (${found.why}) — opening a browser window instead.`);
  }

  const asked = flag('edge') ? 'edge' : (opt('browser') || '').toLowerCase();
  if (asked && !BROWSERS[asked]) fail(`--browser is chrome or edge, not ${asked}`);
  const find = b => BROWSERS[b].filter(Boolean).find(p => fs.existsSync(p));
  // Chrome by default, Edge when there is no Chrome; only the one asked for if asked.
  const which = asked || (find('chrome') ? 'chrome' : 'edge');
  const exe = find(which);
  if (!exe) return defaultBrowser(url, asked);
  const full = flag('fullscreen');
  const profile = path.join(os.tmpdir(), `umage-present-${which}`);
  const argv = [
    `--app=${url}`,
    `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-features=Translate,CalculateNativeWinOcclusion',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    ...(process.platform === 'win32' ? ['--force-device-scale-factor=1'] : []),
    ...(full ? ['--start-fullscreen'] : [`--window-size=${w + FRAME.w},${h + FRAME.h}`, '--window-position=80,60']),
  ];

  const quote = s => /[\s"]/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s;
  console.log(`$ ${[exe, ...argv].map(quote).join(' ')}`);
  if (flag('dry')) return;

  const child = spawn(exe, argv, { detached: true, stdio: 'ignore' });
  child.on('error', e => fail(`Could not start ${exe}: ${e.message}`));
  child.unref();
  console.log(full
    ? `Opened full screen in ${which === 'edge' ? 'Edge' : 'Chrome'}. Share that window (or that screen). F11 leaves full screen.`
    : `Opened a ${w}×${h} window in ${which === 'edge' ? 'Edge' : 'Chrome'}. Share that window, then turn on Optimize in Teams.`);
  console.log('Guide: docs/presenting-online.md');
}

/* The viewer: a borderless window, served from the project by the viewer itself. */
function frameless(found, file, w, h, hash) {
  const deckUrl = path.relative(REPO, file).split(path.sep).join('/') + '?present' + hash;
  const title = (/<title>([^<]*)<\/title>/i.exec(fs.readFileSync(file, 'utf8')) || [])[1] || 'Presentation';
  const { cwd, argv, env } = viewer.launchArgs({ root: REPO, url: deckUrl, w, h, title, client: found.client });
  const quote = s => /[\s"]/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s;
  console.log(`$ ${[found.exe, ...argv].map(quote).join(' ')}`);
  if (flag('dry')) return;
  const child = spawn(found.exe, argv, { cwd, env, detached: true, stdio: 'ignore' });
  child.on('error', e => fail(`Could not start the viewer (${found.exe}): ${e.message}`));
  child.unref();
  console.log(`Opened a frameless ${w}×${h} window. Share that window; drag it by its top edge, Q closes it.`);
}

/* No Chrome, no Edge: the system's default browser, as a plain tab. No exact
   size and no anti-throttling switches, so say what is missing and how to
   get the better window. */
function defaultBrowser(url, asked) {
  const [cmd, argv] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  const name = asked === 'edge' ? 'Edge' : asked === 'chrome' ? 'Chrome' : 'Neither Chrome nor Edge';
  console.log(`${name} was not found${asked === 'chrome' ? ' (set CHROME to its path)' : ''} — opening the default browser instead.`);
  console.log(`$ ${cmd} ${argv.join(' ')}`);
  if (flag('dry')) return;
  const child = spawn(cmd, argv, { detached: true, stdio: 'ignore' });
  child.on('error', e => fail(`Could not open the default browser: ${e.message}`));
  child.unref();
  console.log('Opened in the default browser. Full screen (F11, or Ctrl+Cmd+F on a Mac), then share that window or screen.');
  console.log('For a frameless window: npx decks viewer install. Guide: docs/presenting-online.md');
}

main();
