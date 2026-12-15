# decks — working on the tool

This repository is `@umage.ai/decks`: the deck runtime, its slide partials,
the studio and the Node tools. **Using** it is `shared/docs/DECKS.md` (the
guide every project gets) and `README.md`; this page is for **changing** it.

## How the repo is put together

```
bin/decks.js              # the CLI: init / update / new, and the tool commands
shared/                   # THE RUNTIME — what `decks init` copies into a project
│   ├── styles.css        #   what a deck links: imports theme, engine, project, local CSS IN THAT ORDER
│   ├── engine.css        #   every visual rule (layout, components, print); the maintainer checks read it
│   ├── scripts.js        #   reveals, live reload, review hook; loads project.js + local.js (window.decks)
│   ├── theme.css         #   this repo's own default-theme pick (project-owned: never shipped)
│   ├── project.css/.js   #   the project's own slide CSS / runtime (project-owned: written once by init)
│   ├── local.css/.js     #   a decks repo's additions to its design (project-owned; empty here)
│   ├── themes/default/   #   the neutral theme projects start on
│   ├── slides/*.html     #   the example partials (ten; not a catalogue)
│   ├── docs/             #   DECKS.md (the guide) + slides/ (per-partial docs, generated;
│   │                     #   INSPIRATION, LESSONS, ANIMATION hand-written)
│   ├── redline.ext.js    #   the deck tools inside Redline (studio only)
│   ├── redline/          #   …source.js, settings.js (,), add.js (+)
│   ├── placeholders/     #   a stand-in screenshot for the partials
│   ├── fonts/, vendor/   #   IBM Plex Mono, reveal.js
│   └── template.html     #   what `decks new` starts from
tools/                    # studio, export-pdf, package-deck, shoot, present, check,
│                         #   build-slide-library, export-report, lib/
│   ├── lib/design.js     #   modes (hybrid/design/decks), the design from git, contribute
│   ├── lib/zip.js        #   a folder → .zip with Node's zlib (decks package --zip)
│   ├── build-slide-docs.js  # maintainer: shared/docs/slides/ from the partials + ROUTING
│   └── vendor-reveal.js     # maintainer: bump reveal.js into shared/vendor/reveal/
skills/                   # what `init` installs into .claude/skills/
test/test.js              # the studio and review flows, on scratch projects from `decks init`
docs/contributing/        # how the studio and the review tools work, and their lessons
examples/                 # worked examples (corporate deck + theme, A4 report): in the repo,
│                         #   not the package; the guides link to them on GitHub
slide-library/            # generated (`node bin/decks.js library`): browse every partial
```

**This repo is itself a project** (`decks.json`, `shared/theme.css`), so
every command works here: `node bin/decks.js studio --open` and open
`/slide-library/`. The maintainer checks — slide docs fresh, no literal
colours in `engine.css`, the reveal cascade audit, every component reachable
from a partial — run only here (`check.js`, `MAINTAINER`).

## Rules

- **Nothing in `shared/` names a person, a client or a brand.** It is copied
  into every project and every package. Example content is invented (the
  usual fictional companies, `example.com`); no real people or logos. The identity is the theme's; umage.ai's own lives in its own
  repository.
- **A change to `shared/` reaches every deck of every project on its next
  `decks update`.** Verify it the way a project would: `npm run check`,
  `node bin/decks.js check --visual`, a PDF of the slide library, and
  `npm test`. Presentations have priority: a new feature must not move a
  pixel of an existing deck.
- **Every colour through a token, both surfaces.** Name a token, never an
  `rgba()`; SVGs take `currentColor`; look at both surfaces (`T`).
- **The partial is the source of truth for its doc.** To change what
  `shared/docs/slides/<name>.md` says, edit the partial's comment or
  `ROUTING` in `tools/build-slide-docs.js`, then rebuild
  (`node tools/build-slide-docs.js`). `INSPIRATION.md`, `LESSONS.md` and
  `ANIMATION.md` are hand-written.
- **Keep the partials few.** They are examples of how a slide is built,
  not a catalogue; a kind of slide goes in `INSPIRATION.md` as an idea
  before it becomes a partial here. Projects build their own slides, with
  CSS in their `shared/project.css`.
- **A new partial** needs its file in `shared/slides/`, its styles in
  `engine.css`, an entry in `GROUPS` (`tools/build-slide-library.js`) and in
  `ROUTING`, then `node bin/decks.js library` and the docs rebuild. The
  builders refuse to run otherwise.
- **A new knob** in `scripts.js` gets a row in Settings
  (`shared/redline/settings.js`) and a line in `shared/docs/DECKS.md`.
- **The studio and the review tools** have their own guide —
  `docs/contributing/README.md` and the `editor-dev` skill — and their own
  invariants; read it before touching `shared/redline*`, `tools/studio.js`
  or the hook in `scripts.js`.
- **Every silent failure gets a check**, not a comment.

## Before calling it done

```bash
npm run check                 # static checks, maintainer ones included
npm test                      # ~2.5 min: every studio/review flow + the align sweep
node bin/decks.js check --visual   # the fold, both surfaces, with a studio running
```

Releasing (`.github/workflows/publish.yml`): in a pull request, bump
`version` in `package.json` and add its lines to `CHANGELOG.md` (`npm pack
--dry-run` shows exactly what ships). Once it is merged, tag main:
`git tag v<version> && git push origin v<version>`. The tag runs the checks
and tests, publishes to npm through Trusted Publishing (no token, no 2FA
code) and makes the GitHub release. A new Neutralino (`NEUTRALINO` in
`tools/lib/viewer.js`, and the `optionalDependencies` to match) publishes
the viewer packages first. Actions → Publish to npm → Run workflow is a
dry run.
