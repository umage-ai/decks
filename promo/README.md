# Promo video

A silent product video for LinkedIn, recorded from a real decks project with Playwright. It is fully scripted, so
after any UI change you can regenerate it with one command:

```bash
npm run promo                  # records and encodes → promo/out/decks-promo.mp4 + decks-promo-poster.png
PROMO_FORMAT=web npm run promo # the 16:9 web version → promo/out/decks-promo-web.mp4 + its poster
PROMO_HEADED=1 npm run promo   # show the browser windows while recording
PROMO_DEBUG=1 npm run promo    # print the page's console; a failure leaves promo/out/failed.png
PROMO_PORT=8462 npm run promo  # another port for the studio, when 8461 is taken
```

Needs `ffmpeg` on PATH and installed Chrome (`PW_CHROMIUM=1` uses Playwright's bundled Chromium instead).
It takes about a minute and a half. `promo/out/` is gitignored.

## Spec

| | |
|---|---|
| Audience | Developers, consultants and anyone who presents, scrolling LinkedIn with the sound off |
| Message | Presentations as plain HTML. Built with your AI agent. |
| Format | MP4 · H.264 · yuv420p · 1080×1350 (4:5) · 30 fps · no audio · ~57 s. `PROMO_FORMAT=web`: 1920×1080 (16:9), same storyboard |
| Thumbnail | `decks-promo-poster.png` (the title card at 1.5 s) |
| Sound-off rules | Every scene has a large caption (step + one sentence) and shows the keys pressed |
| Layout | Caption on top · the deck in the studio in a browser frame · a live panel underneath: the terminal, the agent, or the `index.html` diff |
| Honesty | The project is made by the real `decks init` and `decks new` (their output is what the panel shows), served by the real studio. + Slide, Apply to file and Settings are real clicks writing the real file; the PDF export and the check are real runs. The agent step is scripted: the script writes the copy into the draft texts (live reload shows it) and ticks the note through Redline's API, the way `skills/apply-review` describes. Its terminal lines are illustrative. |

## Storyboard

Captions live in `S` at the top of `record.mjs`; the agent's copy in `COPY`. Keep this table in step.

| # | ~Time | Caption | What happens |
|---|---|---|---|
| 0 | 0–3 s | Title card: **decks** · Presentations as plain HTML. Built with your AI agent. | |
| 1 | 3–9 s | 01 · Start: *One command puts a design system in your repo.* | The panel shows `decks init` (its real output), `decks new`, `decks studio`; the deck opens on its title card, then the first slide |
| 2 | 9–19 s | 02 · Add a slide: *Pick a layout from the library.* `A` | Searches "icon", picks icon-cards, types what the slide is for, inserts → *Example copy stays flagged until someone rewrites it.* The panel shows the inserted `data-draft` markup |
| 3 | 19–27 s | 03 · Edit: *Rewrite copy right on the slide.* `E` | Rewrites the heading, Apply to file → *Written straight into index.html.* with the one-line diff |
| 4 | 27–35 s | 04 · Agent: *Your AI agent writes the real copy.* | The agent terminal; the cards, eyebrow and footer arrive by live reload → *Live in the deck. Draft flags gone.* |
| 5 | 35–41 s | 05 · Settings: *Theme, surface, format. One click, in the HTML.* `,` | Settings → Paper; the deck reloads on paper, the panel shows the `<html>` diff |
| 6 | 41–52 s | 06 · Hand over: *A PDF, an offline package, and a check for the fold.* | The overview grid while `decks pdf` and `decks check` run for real |
| 7 | 52–57 s | End card: `npx @umage.ai/decks init` · reveal.js, 60 layouts, Themes, Light & dark, PDF, Offline package, Redline review, Agent skills · github.com/umage-ai/decks | |

## How it works

The same approach as Redline's promo (`umage-ai/redline`, `promo/`):

- **Two pages, composited.** The studio page (1360×760) and `stage.html` (1440×1800, or 2400×1350 for web) are
  recorded separately; ffmpeg overlays the studio at (40, 330), fades it with the title and end cards, and scales the
  result to the output size.
- **Frames come from CDP `Page.startScreencast`** with timestamps; frame durations come from the timestamps, so
  pacing is real time and both pages share one clock.
- **The cursor and click ripple are drawn into the page** (`fakeCursor`), because screencasts have no pointer.
- **Every write reloads the deck** (the studio's live reload); `reloaded()` waits for the new page with the tools up
  before the next step. The scratch project lives in the temp folder and is removed afterwards.
