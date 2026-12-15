---
name: new-theme
description: Build a brand theme and a deck template for a decks project from what the user already has — a website, brand guidelines, existing presentations, logo and font files. Use when the user asks to "make a theme", "use our brand", "make the decks look like our website", "set up a template for us" or "match these slides". Asks what sources exist, takes stock in brand/BRAND.md, assesses the logo and the content, proposes a brief with suggested slides, then builds shared/themes/<name>/, a project template and a sample deck, and checks them against the brief.
---

# A theme and a template from the brand you already have

## When this applies

Trigger when the user wants the project's decks to wear an identity: *"make
a theme from our website"*, *"here are our brand guidelines, set us up"*,
*"make it look like our old PowerPoints"*, *"a template for Acme's decks"*.
Not for one deck's content (`new-presentation`) or one slide (`add-slide`).

The project is a **decks** project: `decks.json` at its root and the runtime
in `shared/`. No `shared/scripts.js`? Run `npx decks init` first. Read
*Themes: one layout, several identities* and *Tokens* in
`shared/docs/DECKS.md`, and the header of `shared/themes/default/theme.css`,
before writing CSS — the selector shape there is load-bearing.

**Which kind of repo** (`decks.json` `"mode"`, *The design from another
repo* in `shared/docs/DECKS.md`): in a **design** repo or a hybrid one,
build as below. In a **decks** repo the design comes from another repo:
a new theme here still goes in `shared/themes/<name>/` and works at once,
but it belongs in the design, so finish by suggesting
`npx decks design contribute`; brand facts the design lacks go in the
design's `brand/BRAND.md` the same way. Do not replace the design's
`shared/theme.css` or `project.css` there. If `decks.json` has
`"extend": false`, stop and say the theme must be made in the design repo.

**What a theme can change** is the identity only: the palette on both
surfaces, the type, the wordmark and a handful of knobs (corners, heading
scale, weights, label face, the mark's size). The layout, the 1280×720
canvas, the partials and their fold budgets are the same for every theme.
Say so early if the user expects a theme to bring its own layouts: those
are project partials and `shared/project.css` (steps 4 and 5), not the
theme.

**Before designing anything, study what is possible.** Read
`shared/docs/slides/TECHNIQUES.md` (the mark moving between slides, links
that survive into the PDF, vertical sub-slides, fragments, formats) and
`shared/docs/slides/INSPIRATION.md` (how consultancies build decks and
reports). Read the worked examples on GitHub —
https://github.com/umage-ai/decks/tree/main/examples/corporate (with its own theme in `theme/`) and
https://github.com/umage-ai/decks/tree/main/examples/report — their `index.html`, CSS and README. They are not
installed with the package; fetch the raw files (raw.githubusercontent.com/umage-ai/decks/main/examples/...) if you cannot browse. They are inspiration, not a starting point: logo position,
title style, agenda, tracker and slide order are decided freshly for this
brand.

**How this goes: open, then tighter.** Every brand arrives differently: a
full guideline PDF, or a URL and nothing else; a team page with fifteen
portraits, or no people at all; a crisp SVG logo, or a 200px PNG. Do not
follow a fixed recipe. Look at what there is (steps 1–2), say what you
found and what you suggest, ask when in doubt, and build only what the
user agreed to (steps 3–7). Each step narrows the one before.

**It is a start, not the finished system.** This runs once, to give the
project a strong first theme, template and sample deck. The project then
grows with use: every deck adds slides worth keeping to `brand/slides/`,
new facts (a new hire, a new figure, a better logo file) to
`brand/BRAND.md`, and the theme gets refined as people present with it.
Build for that: a clear `BRAND.md`, partials with comments that say how
they grow, nothing that has to be redone to add to it.

## 1. Ask what there is to work from

One message, every question at once, and say that a website alone is
enough to start. Use the harness's question tool if it has one.

**Every question carries your suggestion.** Take a quick look at what the
user gave (the site's homepage is usually enough) before asking, so each
question comes with a concrete recommendation and its reason: "I suggest
`nordic-makers`, as the project default", "I suggest dark first: the site
is dark and these read as pitch decks". The user can then answer "use your
suggestions" and get a good result; a question without a suggestion is
work handed back. Ask for:

- **Website** — the URL(s) whose look the decks should match.
- **Brand guidelines** — a PDF, a link, a Figma file: palette, type, logo
  rules, tone.
- **Existing presentations** — `.pptx`, `.key`, a PDF export, a Google Slides
  link. Often the truest record of how the brand looks on a slide.
- **Logo** — SVG if they have one (it matters: see step 3), for dark and for
  light backgrounds.
- **Fonts** — the files and their licence, or just the names.
- **Who presents** — name, role, email, phone, address, for the cover and
  the closing slide; and a portrait or two if a team slide belongs in the
  project.
- **The theme's name** (kebab-case, usually the company) and whether it
  becomes the **project default** or one brand among several (a client you
  co-present with).
- **Which surface comes first** — dark (keynote, pitch) or paper (workshop,
  handout). Both are built either way.

Paths, URLs and attachments all work. Start with what arrives; do not wait
for a perfect set.

**A short interview when the answer is too open.** Only a company name, a
site that says little, or no idea what the decks are for? Ask a few
questions before guessing — at most one round, three to five questions,
each with your suggested answer so the user can just say yes: what the
decks are for (pitches, client workshops, internal reviews, reports), who
sees them, how the brand should feel on a slide (calm, bold, technical,
warm), and anything they dislike in their current slides. Skip it when the
sources already answer these.

## 2. Take stock, assess, then propose before building

### The inventory: `brand/BRAND.md`

Read every source and write down what it gives, with where each item came
from, in `brand/BRAND.md`. That file is the record the rest of the work
builds from, and the next person's way to update the theme. Collect what
the sources actually have:

- logo files and their formats (inline SVG, SVG file, favicon, PNG, the
  guidelines' PDF), with your assessment (see *The logo* below);
- palette, fonts, corner radii, heading weights, label style;
- voice: a few real lines from the site (headline, tagline, claims);
- real content a deck could use: people and portraits, figures, client or
  partner logos, quotes, product images, a recurring visual motif.

**Write down what is missing too** ("no people on the site", "no figures",
"logo only as a 180px PNG"). Missing is normal; it decides what not to
build. A team slide without people, or a stat row without real numbers, is
worse than no slide.

- **Website**: fetch the HTML and its stylesheets; CSS custom properties
  (`--primary`, `--color-*`) and the most repeated colours on buttons,
  links, headings and backgrounds are the palette. `font-family` and
  `@font-face` give the type, and where it is served from. The logo is
  usually an inline `<svg>` or the header's `<img>`; the favicon and
  `og:image` are fallbacks. Note corner radii, heading weights, and whether
  labels are uppercase or set in a mono.
- **Guidelines**: take their numbers over anything sampled from a page —
  hex values, the type scale, clear-space and minimum-size rules for the logo,
  colours they forbid together.
- **PowerPoint**: it is a zip. `ppt/theme/theme1.xml` holds the colour
  scheme (`<a:clrScheme>`: dk1/lt1/dk2/lt2/accent1-6) and the fonts
  (`<a:fontScheme>`); `ppt/media/` the logo and images;
  `ppt/slideMasters/` how the title and closing slides were laid out.
  Keynote and PDF exports: read them visually.
- **Conflicts**: guidelines beat the website, and the website beats old
  slides — unless the user says the slides are the current look.

### The logo: take what is there, assess it, recommend

Prefer a vector, and look for one before settling: an inline `<svg>` in the
header, an `.svg` file, an SVG favicon, the guidelines' PDF (vector logos
extract from it), `ppt/media/` in an old deck. Then assess what you have
and **say what you recommend, and why**:

- **A vector** — use it. Make the two surface versions (`mark-white.svg`,
  `mark-ink.svg`); text outlined to paths, as in step 3.
- **Only a raster (PNG, JPG)** — look at it on both surfaces. A transparent
  background? Does it read on dark *and* on paper as it is, or does it need
  a light and a dark version (one may exist on the site: a footer logo, a
  dark-mode logo)? Is it big enough for the cover (about 3× the drawn size)?
- **Tracing to a vector** is worth recommending when the logo is flat:
  few solid colours, clean shapes, a wordmark in a findable typeface, a
  simple symbol. Say "I recommend tracing it, because it is two flat
  colours and simple shapes", trace it, compare the trace with the original
  side by side, and mark it **provisional** in `BRAND.md` until the user
  confirms or sends the real file.
- **Recommend against tracing** when it would not be faithful: gradients,
  photographic or textured detail, fine hairlines, an illustration, a
  source too small to see the curves. Say so ("I recommend not tracing it,
  because the gradient and fine lines would not survive; I'll use the PNG
  and you can send the vector later"). The runtime takes any image as the
  mark (`--mark: url("mark-white.png")` in the theme).
- **A raster that cannot work on one surface** (a dark logo on a dark
  canvas, no light version) — say so and offer the choices: a white-out
  version made from its shape, a paper-only cover, or a request for the
  file.

### The brief: findings and suggestions, then a yes

Show the user a **short brief** and wait for a yes:

- **What you found**: the accent and the neutrals per surface, the faces
  (and any substitute), the logo and your recommendation for it, the knobs
  (corners, heading weight), what you derived rather than found, and what
  is missing.
- **Layout decisions**, from their old slides or guidelines where they
  exist and proposed where they do not: where the mark sits (corner, size),
  the title style (a short headline or a full-sentence action title,
  centred or top-anchored), whether decks have an agenda and a tracker, and
  the opening and closing slides.
- **Suggested slides** for what their decks are for, and why: the slides
  this brand will need that the shared partials do not cover (a team grid
  if the site has a roster, a portfolio wall if it shows client logos, a
  case slide if it tells stories with numbers…). Take ideas from
  `INSPIRATION.md` and the brand's own site, not from the list of partials
  that happen to exist: suggest what is needed, and leave out what is not.
- **Optionally a signature moment**: one piece of motion that feels like
  the brand, if the site has a character for it — the mark travelling from
  the cover into the corner, a cover that builds in the site's rhythm, the
  site's own underline or highlight on the accent word (mechanics in
  `TECHNIQUES.md`). A suggestion, not a requirement; a sober brand may be
  better without.
- **Open questions**: anything you are unsure of. Ask rather than guess.

Correcting a brief costs one message; correcting a finished theme costs a
rebuild. Once the user agrees, add the decisions to `BRAND.md`: from here
on the brief is the plan, and steps 3–7 build and check exactly that.

## 3. Build the theme: `shared/themes/<name>/`

Copy `shared/themes/default/` to `shared/themes/<name>/` and edit the copy.
Keep **the three blocks with the same selectors**, in the same order
(`:root` knobs; `:root, <dark islands>` dark; `[data-theme="light"]` paper).

- **Palette, both surfaces, every token.** Most brands are defined on one
  surface (usually white); derive the other. The accent usually needs a
  lighter tint on dark (`--brand`) and a deeper one on paper, and
  `--brand-text` must stay readable as text on `--canvas`. The `--fg` /
  `--bc` / `--sh` / `--ob` triplets are the same colours as space-separated
  RGB. Status colours (`--ok`, `--warn`, `--bad`, `--info`) are tuned per
  surface, not reused. Literal colours belong **only** in these blocks;
  `decks check` fails them anywhere else.
- **Type.** Self-host static woff2 per weight in `fonts/`, with an
  `@font-face` each and the licence file beside them, the way the default
  ships IBM Plex Sans — it is what makes a package work offline and a PDF embed one
  real font. Open faces (OFL — most of Google Fonts) can be downloaded and
  vendored. A commercial face needs the user's files and a licence that
  allows embedding; without those, pick the closest open face, say which and
  why, and leave the real one a one-line swap. Delete the IBM Plex Sans files and
  their `@font-face` rules if the theme no longer uses them. Set
  `--font-sans`, `--font-mono`, `--font-label`, and `--h-scale` (a wider face
  needs smaller headings; check the fold after changing it).
- **Wordmark: one picture per surface**, as the brief decided (*The logo*
  in step 2). Preferably two flat-filled SVGs, `mark-white.svg` (dark
  surface) and `mark-ink.svg` (paper), with text **outlined to paths** — no
  `<text>`, no font references, no external images, no gradients that print
  badly. A raster mark is a PNG per surface, at least 3× its drawn size,
  with `--mark` pointing at it. Set `--mark-ratio` from the viewBox or the
  pixel size (width / height). The mark is drawn large on the cover and the
  closing slide (`--mark-size`, its height in px) and small in the top-right
  corner of every other slide (`--mark-size × --mark-corner`). Respect the
  guidelines' minimum size there; `--mark-corner: 0` drops the corner mark
  if the brand rules it out.
- **Knobs**: `--radius-k` (0.5 sharp … 1.5 soft), `--w-strong` /
  `--w-heavy`, `--h-tracking`, `--label-k`, `--body-lh`, `--texture` if
  the brand has a paper grain.
- **Rewrite the header comment** for this brand: where each value came from
  (so the next person can update it), and anything derived or substituted.
- **Component overrides are a last resort.** If the brand truly needs one,
  scope it under `[data-brand="<name>"]` and tell the user; first ask whether
  it should be a knob instead.

**Make it the default** when the user said so: in `shared/theme.css`
(project-owned, never touched by `decks update`) point the `@import` at
`themes/<name>/theme.css` and set `--default-theme: <name>`. Otherwise decks
opt in with `data-brand="<name>"` plus the theme's `<link>` after
`styles.css`.

## 4. The project's own slides: `brand/slides/`

The closing slide and anything with real people belong to the project. Add
`"partials": ["brand/slides"]` to `decks.json` and write, from the shared
partials (same names replace them):

- `outro.html` — the real tagline and contact details from step 1. **Never
  invent contact details**; leave `hello@example.com` and say so if none
  were given.
- `cover.html` — the presenter's real name and role in `.cover-meta`, if
  one person usually presents.
- The suggested slides the user agreed to (step 2), built from the real
  content in `BRAND.md`: a team slide only with real people and portraits
  (images in `brand/assets/`, linked as `../brand/assets/...`), sized for
  the real count — seven people is a grid of seven, not three slots. Their
  CSS goes in `shared/project.css`; save each here with a leading comment
  that says how it grows ("repeat `.team-card` per person; the grid
  wraps").
- The layouts the brief decided: an agenda, a content slide with the
  brand's title style (and tracker, source line, sticker if it uses them),
  the mark's position. Their CSS goes in `shared/project.css`; the
  mechanics and their traps (moving the corner mark, auto-animate,
  `center: false` and print) are in `TECHNIQUES.md`.

Keep each partial's leading comment, edited for this project.

## 5. The template: `brand/template.html`

Copy `shared/template.html` to `brand/template.html` and set
`"template": "brand/template.html"` in `decks.json`; `decks new` uses it from
then on and fixes every `../` for a deeper folder.

- `data-theme` → the surface from step 1; for a non-default theme, add
  `data-brand` and the theme `<link>`.
- A favicon in the brand colours (the inline SVG data URL in the template,
  recoloured).
- The cover first and the project's outro last, as in the shared
  template. Leave the slides between them empty: a template is a starting
  point, and seeded content is what `new-presentation` does per deck.
- The `Reveal.initialize` settings the layout needs (`center: false` for
  top-anchored titles, say).

## 6. A sample deck that shows it off

`npx decks new decks/<name>-sample --title "<Brand> sample"`, then seed it
(read each partial's comment first; `shared/docs/slides/README.md` routes
intent to partial). It shows **this brand's** decks, not a tour of the
partials: the slides from the brief (step 2), with the brand's real
content from `BRAND.md`, plus enough shared partials to exercise the
palette and the type (a statement, a two-column, a quote — whatever suits
what the decks are for). The signature moment, if there is one. A
slide kind with no real content to fill it is left out. Write the copy in
the brand's own voice, taken from its website. Mark example text
`data-draft` and each seeded `<section>` `data-draft="<partial>"`.

## 7. Check it and look at it

1. `npx decks check` — the `themes` check fails an incomplete palette,
   unreadable text, a missing file, a literal colour outside the palette
   blocks, a `data-brand` without its `<link>`.
2. `npx decks studio` running, then `npx decks check --visual` — the fold on
   both surfaces (a new face moves line breaks).
3. `npx decks shoot decks/<name>-sample --theme both` and **read the PNGs**:
   is the mark crisp and the right size, does the accent read as theirs,
   is body text comfortable on both surfaces? Compare with the website or the
   old slides side by side, and fix what does not look like them.
   **Then go through the brief in `BRAND.md` item by item**: is every agreed
   decision built, does every name, figure and quote come from a source,
   does any slide still look like the default theme rather than this brand?
   Fix what fails before handing over.
4. `npx decks library`, then `/slide-library/?brand=<name>` in the studio —
   every partial in the new theme, both surfaces (`T`). Anything broken there
   is broken in some future deck.

## 8. Hand over

Tell the user:

- what was built: `brand/BRAND.md`, `shared/themes/<name>/`,
  `brand/template.html`, `brand/slides/`, `decks/<name>-sample/`, and the
  `decks.json` / `shared/theme.css` changes;
- what was **derived or substituted** (the second surface, a stand-in
  font, a traced or raster mark) and what would replace it;
- what was **left out for lack of content** (no team slide: no people on
  the site) and what would bring it in;
- `npx decks studio decks/<name>-sample --open` to look, **,** → Theme to
  compare against the default, and `npx decks new <folder>` for the next
  deck, now on the template;
- that it grows from here: slides worth keeping go into `brand/slides/`,
  new facts into `brand/BRAND.md`, and the next decks get better for it.

## Guardrails

- **Inside `shared/`, only `shared/themes/<name>/`, `shared/theme.css`,
  `shared/project.css` and `shared/project.js` are the project's.** Everything else is replaced by `decks update`; a fix
  needed there is upstream work — ask.
- **Download, never hotlink.** Fonts, logos and images are copied into the
  project; a deck must work offline and in a PDF.
- **Respect licences.** No commercial font vendored without the user's
  licence; no logo the user is not entitled to use (a client's logo needs
  their say-so to be in the deck).
- **Nothing invented about real people** — names, roles, contact details and
  portraits come from the user or their sources.
- **A theme is not a layout.** The theme carries the identity. The
  brand's layout choices (title style, mark position, agenda, tracker) go
  in `shared/project.css` and `brand/slides/`, never in component
  overrides inside the theme. A device mock that stays dark on paper takes
  `data-theme="dark"` on its element; never add a selector to the theme's
  dark block (the `themes` check refuses it).
- **The examples are not a house style.** Do not copy
  `examples/corporate` or its theme into a brand; take its
  mechanics and design the rest for this brand.
