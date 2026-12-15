# decks

**Presentations as plain HTML, built to be worked on with an AI agent.**

`@umage.ai/decks` is a design system and a toolchain for slide decks on
[reveal.js](https://revealjs.com/): a vendored runtime every deck shares, a
local studio with live reload and in-deck review
([Redline](https://github.com/umage-ai/redline)), PDF and offline-package
export, checks for everything that fails silently, and agent skills that know
how to build a deck from it.

A deck is one `index.html`. It opens from disk, presents from the browser,
prints to a PDF a client can keep, and packs into a folder that works on a
conference laptop with the wifi off.

```bash
npm i -D @umage.ai/decks                  # in your repo (npm init -y first if it has no package.json)
npx decks init                            # runtime, settings, agent skills
npx decks new talks/kickoff               # a deck from the template
npx decks studio talks/kickoff --open     # live reload + review in the deck
npx decks pdf talks/kickoff               # the hand-over PDF
```

**Install it first.** `npx decks` runs the copy in your `node_modules`;
without one, npx looks up the unrelated package called `decks` on npm. The
install also pins the version every deck in the repo was built with. Node
20+, and Chrome or Edge for the PDF, package, screenshot and present
commands.

**Then make it yours.** Ask your agent to *"make a theme from our website"*:
the `new-theme` skill asks what you have — website, brand guidelines, old
presentations, logo and fonts — and builds your theme, a project template
and a sample deck from it.

## What you get

- **A design system, not a catalogue.** A handful of example slides
  (cover, statement, two columns, three cards, a stat row, a quote, …) and
  an inspiration guide to the rest, so your agent builds the slides each
  talk needs, with their CSS in your own `shared/project.css`. Two worked
  examples live in [`examples/`](examples/) here, not in the package: a
  consultancy deck in its own theme and an A4 report. All on one
  1280×720 canvas with measured fold budgets, one motion curve, light and
  dark surfaces, and paged formats (A4, Letter, LinkedIn carousels) from
  the same markup.
- **Themes.** The identity — palette on both surfaces, type, wordmark, a few
  layout knobs — is a folder. Start on `themes/default`, copy it to make
  yours, keep several.
- **The studio.** `decks studio` serves the project with live reload and puts
  Redline on every deck: **E** rewrite text in place, **C** pin a comment for
  your agent, **K** sketch what you mean over the slide, **+** add a slide
  from the library, **,** settings (theme, format, surface, timer, rehearsal,
  speaker notes, present online). Notes are markdown in `.redline/`; the
  `apply-review` skill works through them — or **Alt+Shift+A** opens the
  agent toolbar and Claude Code (or your CLI) applies them right there, its
  questions in a card on the slide.
- **Hand-over that does not break.** `decks pdf` (images downscaled, fonts
  embedded once, agenda links live), `decks pdf --notes` (the speaker's
  copy), `decks package` (one offline folder plus its PDF), `decks present`
  (a clean window to share in Teams, Zoom or Meet).
- **`decks check`.** Overflow past the fold is silent in a browser and in a
  PDF; so are `#/id` links that die in print and `#id` links to nothing, a theme missing a colour, a
  partial with a client's name in it. The check is the build:
  `decks check --visual` sweeps every slide of every deck on both surfaces.
- **Written for agents.** `shared/docs/DECKS.md` is the guide;
  `shared/docs/slides/` explains the examples with their hard limits and
  describes what else to build; `init` installs the `new-theme`, `new-presentation`,
  `add-slide` and `apply-review` skills and points your `AGENTS.md` / `CLAUDE.md` at all of it.

## How it fits in your repo

```
your-repo/
├── decks.json          # optional settings
├── shared/             # the runtime, vendored — `decks update` refreshes it
│   ├── theme.css       # yours: which theme is the default
│   ├── project.css     # yours: CSS for the slides you build
│   ├── project.js      # yours: their runtime, if they need one
│   └── themes/<yours>/ # yours: your identity, beside themes/default
├── brand/slides/       # yours (optional): your own partials — people, outro, …
└── talks/kickoff/index.html
```

**The runtime is vendored, not imported.** A deck links `../shared/`, so it
needs no `node_modules` to open, print or hand over. `decks update` replaces
exactly the files the tool owns (`shared/.decks-manifest.json` lists them),
reports any you edited instead of overwriting them, and never touches what
you added — your themes, your images, `shared/theme.css`.

`decks.json`, every key optional:

```json
{
  "partials": ["brand/slides"],
  "template": "brand/template.html",
  "checks": "tools/checks.js",
  "private": ["acme"],
  "presenter": "Presented by Example Co · hello@example.com",
  "ignore": ["shared/"]
}
```

`partials` adds your own slide partials (a name that matches a built-in one
replaces it); `template` is what `decks new` starts from; `checks` is a
module with your own checks; `private` lists names that must never reach
`shared/slides`; `presenter` signs the package README.

### The design in one repo, the decks in others

A company can keep **one design repo** (themes, partials, template, brand
facts) and let each person, team or client engagement keep **their decks
in a repo of their own**:

```bash
npx decks init brand --mode design
npx decks init talks --mode decks --design https://github.com/acme/brand.git
```

A decks repo takes the design over git (any host, your own access), on a
branch to follow it or a tag to pin it, and `decks update` copies it in
beside the runtime. Making a deck there still extends the design as you
go, in `shared/local.css` and the design's own folders, and
`decks design contribute` sends those additions back as a pull request.
Everything else stays the same: a repo without `"mode"` holds both, as
before. The guide, `shared/docs/DECKS.md`, has the details.

## Commands

| Command | |
|---|---|
| `decks init [dir]` | vendor the runtime, write `decks.json`, install the skills (and Redline's) |
| `decks init <dir> --mode design` / `--mode decks --design <git> [--ref …]` | a design repo, or a decks repo whose design comes from one |
| `decks update [--force] [--dry-run]` | bring `shared/` up to this version, and the design |
| `decks design [contribute] [--dry-run]` | a decks repo: its design and what it changed there; send it back |
| `decks new <folder> [--title …] [--light]` | a deck from the project's template |
| `decks studio [deck] [--open] [--port N] [--dev]` | the local studio |
| `decks pdf <deck> [--notes] [--full-res]` | the hand-over PDF, or the speaker's copy |
| `decks package <deck> [--no-pdf] [--zip]` | an offline folder for the room; `--zip` adds `package.zip` for an upload |
| `decks publish <deck> [--no-pdf] [--skip-package] [--dry-run] [-- args]` | package it, then run the `publish` command from `decks.json` (`{zip}` hands it the zip) |
| `decks shoot <deck> [--slides 3,7.2] [--theme both]` | screenshots into `<deck>/screenshots/` |
| `decks present <deck> [--window \| --fullscreen] [--edge] [--size 1920x1080]` | a presenting window for a meeting: frameless by default |
| `decks check [--visual]` | the static checks, and the fold sweep |
| `decks library` | every partial as a browsable deck, in `slide-library/` |
| `decks report <file.html>` | a print report to an A4 PDF |

## Contributing

The runtime, partials and tools live here; `shared/` in this repo is the
source of what `init` copies. See `CLAUDE.md` for how the repo is put
together and `docs/contributing/` for the studio and review tools.

```bash
npm install
npm test             # the studio and review flows in headless Chrome, on scratch projects
npm run check        # the static checks, including the maintainer ones
node bin/decks.js studio --dev
```

## Licence

MIT © umage.ai. reveal.js, IBM Plex Sans and IBM Plex Mono are included under their
own licences (`shared/vendor/reveal/LICENSE`, `shared/themes/default/fonts/`,
`shared/fonts/`).
