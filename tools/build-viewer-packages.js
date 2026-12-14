#!/usr/bin/env node
/* ============================================================
   maintainer: build the frameless viewer's npm packages
   ------------------------------------------------------------
     node tools/build-viewer-packages.js            → viewer/<package>/ for every platform
     node tools/build-viewer-packages.js --publish  → …and npm publish each one

   The viewer (tools/lib/viewer.js) is Neutralinojs's native binary, one per
   platform. Neutralino publishes them only as one zip on GitHub, so this
   repackages them the way esbuild ships its own: a small package per
   platform, with `os` and `cpu` set, listed in @umage.ai/decks's
   optionalDependencies. npm installs the one that matches the machine and
   skips the rest, so `npm i -D @umage.ai/decks` brings the viewer with it
   and nothing is downloaded at run time.

   The packages are versioned as the Neutralino release they carry. To move
   to a new release: bump NEUTRALINO in tools/lib/viewer.js, run this with
   --publish, and bump the optionalDependencies in package.json to match.
   Publish them BEFORE a decks release that names the new version — an
   optional dependency npm cannot find is skipped silently, and the viewer
   then falls back to `decks viewer install`.

   viewer/ is build output (gitignored).
   ============================================================ */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const viewer = require('./lib/viewer');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'viewer');

const LICENSE_URL = `https://raw.githubusercontent.com/neutralinojs/neutralinojs/v${viewer.NEUTRALINO}/LICENSE`;

async function text(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

async function main() {
  const zip = await viewer.fetchRelease(console.log);
  const license = await text(LICENSE_URL);
  const client = await viewer.get(viewer.CLIENT);   // @neutralinojs/lib's window.Neutralino, MIT
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const [target, file] of Object.entries(viewer.TARGETS)) {
    const [os, cpu] = target.split('-');
    const name = `@umage.ai/decks-viewer-${target}`;
    const dir = path.join(OUT, `decks-viewer-${target}`);
    const exe = os === 'win32' ? 'decks-viewer.exe' : 'decks-viewer';
    fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'bin', exe), viewer.unzipEntry(zip, file), { mode: 0o755 });
    fs.writeFileSync(path.join(dir, 'LICENSE'), license);
    fs.writeFileSync(path.join(dir, 'bin', viewer.CLIENT_FILE), client);
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
      name,
      version: viewer.NEUTRALINO,
      description: `The frameless presenting window for @umage.ai/decks on ${target}: the Neutralinojs ${viewer.NEUTRALINO} binary (MIT).`,
      license: 'MIT',
      repository: { type: 'git', url: 'git+https://github.com/umage-ai/decks.git' },
      os: [os],
      cpu: [cpu],
      files: ['bin/', 'LICENSE'],
      publishConfig: { access: 'public' },
    }, null, 2) + '\n');
    fs.writeFileSync(path.join(dir, 'README.md'),
      `# ${name}\n\nThe frameless viewer for [@umage.ai/decks](https://github.com/umage-ai/decks) on ${target}: `
      + `\`decks present <deck> --frameless\`. You do not install this yourself — @umage.ai/decks lists it as an optional `
      + `dependency and npm picks the package for your machine.\n\nIt is the unmodified [Neutralinojs](https://neutralino.js.org) `
      + `${viewer.NEUTRALINO} binary (\`${file}\`) and its client library (\`@neutralinojs/lib\`), both MIT licensed; see LICENSE.\n`);
    const size = fs.statSync(path.join(dir, 'bin', exe)).size;
    console.log(`  ${name}@${viewer.NEUTRALINO}  ${(size / 1048576).toFixed(1)} MB`);
    if (process.argv.includes('--publish')) {
      execFileSync('npm', ['publish', '--access', 'public'], { cwd: dir, stdio: 'inherit', shell: process.platform === 'win32' });
    }
  }
  console.log(`Wrote ${path.relative(ROOT, OUT)}/ — ${Object.keys(viewer.TARGETS).length} packages`);
}

main().catch(e => { console.error(e.message); process.exit(1); });
