/* ============================================================
   The frameless viewer: a deck in a window with no frame at all
   ------------------------------------------------------------
   A Chromium app window always draws its own 30px title bar, and a meeting
   app sharing that window shares the bar too. Full screen has no bar but
   fills a monitor. The viewer is the third way: a borderless window exactly
   the size of the deck, so sharing that window shares the slide and nothing
   else.

   It is Neutralinojs (MIT, neutralino.js.org): a ~3 MB native binary per
   platform that opens a window around the system's own web engine —
   WebView2 (Edge) on Windows, WKWebView (Safari) on macOS, WebKitGTK on
   Linux — and serves the project folder to it. Nothing is bundled into the
   deck: the viewer only shows it.

   WHERE THE BINARY COMES FROM, first match:
     1. @umage.ai/decks-viewer-<platform>-<arch>, an optional dependency of
        @umage.ai/decks: npm installs the one package that matches the
        machine and skips the rest (the way esbuild ships its binaries).
        Built by tools/build-viewer-packages.js.
     2. The cache (~/.cache/decks-viewer/<version>/, or %LOCALAPPDATA% on
        Windows), filled by `decks viewer install`, which downloads the
        official release zip from GitHub and keeps this platform's binary.

   THE WINDOW. --path is a throwaway app folder in the temp dir holding a
   link to the project (res/) and the client library, so Neutralino's log
   and state never land in the project; it serves the deck from there over
   its own localhost server
   with ?present (a live talk: no review keys, no live reload). The size is
   physical pixels (useLogicalPixels off), so 1280x720 is exactly what the
   meeting app captures, as present.js pins Chrome to scale 1. The deck's
   own runtime (scripts.js) finds Neutralino's injected client and adds what
   a window without a frame needs: drag it by its top edge, Q to close.
   ============================================================ */

const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const https = require('https');

const NEUTRALINO = '6.11.0';
const RELEASE = `https://github.com/neutralinojs/neutralinojs/releases/download/v${NEUTRALINO}/neutralinojs-v${NEUTRALINO}.zip`;
/* The client library (window.Neutralino) is not built into the binary: an
   app normally bundles it. The viewer serves it from its app folder and the
   deck's runtime loads it (scripts.js, initViewer). Same version as the binary. */
const CLIENT = `https://cdn.jsdelivr.net/npm/@neutralinojs/lib@${NEUTRALINO}/dist/neutralino.js`;
const CLIENT_FILE = 'neutralino.js';

/* npm platform/arch → the file in Neutralino's release zip. */
const TARGETS = {
  'win32-x64': 'neutralino-win_x64.exe',
  'darwin-x64': 'neutralino-mac_x64',
  'darwin-arm64': 'neutralino-mac_arm64',
  'linux-x64': 'neutralino-linux_x64',
  'linux-arm64': 'neutralino-linux_arm64',
};
const key = () => `${process.platform}-${process.arch}`;
const exeName = () => (process.platform === 'win32' ? 'decks-viewer.exe' : 'decks-viewer');

function cacheDir() {
  const base = process.platform === 'win32'
    ? (process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'))
    : (process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'));
  return path.join(base, 'decks-viewer', NEUTRALINO);
}

/* The binary for this machine, or null with the reason. */
function findBinary(fromDirs = []) {
  if (!TARGETS[key()]) return { exe: null, why: `no viewer build for ${key()}` };
  const pkg = `@umage.ai/decks-viewer-${key()}`;
  for (const dir of [...fromDirs, __dirname]) {
    try {
      const pj = require.resolve(`${pkg}/package.json`, { paths: [dir] });
      const exe = path.join(path.dirname(pj), 'bin', exeName());
      if (fs.existsSync(exe)) return { exe, client: path.join(path.dirname(exe), CLIENT_FILE), from: pkg };
    } catch (e) { /* not installed there */ }
  }
  const cached = path.join(cacheDir(), exeName());
  if (fs.existsSync(cached)) return { exe: cached, client: path.join(cacheDir(), CLIENT_FILE), from: cacheDir() };
  return { exe: null, why: `${pkg} is not installed and nothing is cached — run: npx decks viewer install` };
}

/* ---- download + unzip (no dependencies: zip is a central directory and deflate) ---- */
function get(url, hops = 0) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'user-agent': 'decks-viewer' } }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && hops < 5) {
        res.resume();
        return resolve(get(new URL(res.headers.location, url).href, hops + 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`${url}: HTTP ${res.statusCode}`)); }
      const parts = [];
      res.on('data', c => parts.push(c));
      res.on('end', () => resolve(Buffer.concat(parts)));
      res.on('error', reject);
    }).on('error', reject);
  });
}

function unzipEntry(buf, name) {
  // End of central directory: the last 0x06054b50.
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error('not a zip');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central directory');
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const fname = buf.toString('utf8', p + 46, p + 46 + nlen);
    if (fname === name) {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + csize);
      if (method === 0) return Buffer.from(data);
      if (method === 8) return zlib.inflateRawSync(data);
      throw new Error(`unsupported compression ${method}`);
    }
    p += 46 + nlen + xlen + clen;
  }
  throw new Error(`${name} is not in the release zip`);
}

async function fetchRelease(log = () => {}) {
  log(`Downloading Neutralinojs ${NEUTRALINO} (MIT) from GitHub…`);
  return get(RELEASE);
}

/* `decks viewer install`: this platform's binary into the cache. */
async function install(log = console.log) {
  const file = TARGETS[key()];
  if (!file) throw new Error(`No viewer build for ${key()}.`);
  const zip = await fetchRelease(log);
  const dir = cacheDir();
  fs.mkdirSync(dir, { recursive: true });
  const exe = path.join(dir, exeName());
  fs.writeFileSync(exe, unzipEntry(zip, file), { mode: 0o755 });
  fs.writeFileSync(path.join(dir, CLIENT_FILE), await get(CLIENT));
  log(`Installed ${exe}`);
  return exe;
}

/* ---- launch ---------------------------------------------------------------------- */
/* Keep painting when the meeting app covers the window (WebView2; the same
   switches present.js gives Chrome). WKWebView and WebKitGTK ignore it. */
const WEBVIEW2_ARGS = '--disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows '
  + '--disable-renderer-backgrounding --disable-background-timer-throttling';

/* An app folder in the temp dir: the client library at its root, and a link
   to the project as res/, so a deck is /res/<deck>/ and its ../shared/
   paths resolve inside the project. */
function appDir(root, client) {
  const id = require('crypto').createHash('sha1').update(path.resolve(root)).digest('hex').slice(0, 10);
  const dir = path.join(os.tmpdir(), `decks-viewer-${id}`);
  fs.mkdirSync(dir, { recursive: true });
  const res = path.join(dir, 'res');
  /* res is a LINK to the project: remove the link itself, never what it
     points at — unlink/rmdir only, nothing recursive. */
  let st = null;
  try { st = fs.lstatSync(res); } catch (e) { /* none yet */ }
  if (st) {
    if (!st.isSymbolicLink() && !(process.platform === 'win32' && st.isDirectory())) throw new Error(`${res} is not a link; leaving it alone`);
    try { fs.unlinkSync(res); } catch (e) { fs.rmdirSync(res); }
  }
  fs.symlinkSync(path.resolve(root), res, process.platform === 'win32' ? 'junction' : 'dir');
  if (client && fs.existsSync(client)) fs.copyFileSync(client, path.join(dir, CLIENT_FILE));
  fs.writeFileSync(path.join(dir, 'neutralino.config.json'), JSON.stringify({
    applicationId: 'ai.umage.decks.viewer',
    version: '1.0.0',
    defaultMode: 'window',
    documentRoot: '/',
    url: '/',
    enableServer: true,
    enableNativeAPI: true,
    tokenSecurity: 'none',   // local only, and the allow-list below is just closing and moving the window
    logging: { enabled: false, writeToLogFile: false },
    nativeAllowList: ['app.exit', 'window.*'],
    modes: { window: {
      title: 'Presentation', width: 1280, height: 720, borderless: true, resizable: false, center: true,
      useSavedState: false, useLogicalPixels: false, exitProcessOnClose: true,
      enableInspector: false, injectGlobals: true, injectClientLibrary: true, webviewArgs: WEBVIEW2_ARGS,
    } },
  }, null, 2));
  return dir;
}

/* argv for the binary; `url` is the deck's path inside the project, query and hash included. */
function launchArgs({ root, url, w, h, title, client }) {
  const dir = appDir(root, client);
  return { cwd: dir, argv: [
    `--path=${dir}`, '--res-mode=directory',
    `--url=/res/${url.replace(/^\/+/, '')}`,
    `--window-title=${title || 'Presentation'}`,
    `--window-width=${w}`, `--window-height=${h}`,
    '--window-borderless', '--window-resizable=false', '--window-center',
  ], env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: WEBVIEW2_ARGS } };
}

module.exports = { NEUTRALINO, RELEASE, CLIENT, CLIENT_FILE, get, TARGETS, findBinary, install, launchArgs, fetchRelease, unzipEntry, exeName };
