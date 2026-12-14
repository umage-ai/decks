# Animation — how content arrives on a slide

**Hand-written, not generated. Edit this file directly.**

Sequencing is the thing that makes a deck look like we know what we are doing,
and it is also the easiest thing to get subtly wrong in a way nobody reports —
they just come away feeling the deck was ordinary. A slide where everything is
present on arrival reads as a document that happens to be projected. A slide
where things arrive in the order you say them reads as a performance.

Read this before adding a reveal or retiming one.

## The mechanism, in one paragraph

Put `auto-reveal` on an element and it starts invisible and 14px low. The
runtime in `shared/scripts.js` (`initAutoReveal`) adds `.visible` after a
delay, per element, on the **active slide only**, and re-runs on every
`slidechanged` — so walking back and forth replays the sequence. Timing comes
from `data-auto-reveal-delay="900"` (ms) on the element, or from
`data-auto-reveal-start` / `data-auto-reveal-step` on the `<section>` for a
uniform ladder. **Prefer explicit per-element delays** for anything under a
dozen items: the ladder is for tables and long lists where the step is
mechanical.

## The five rules

**1. The header does not animate.** Eyebrow and `<h2>` are the anchor — they
tell the room what this slide is while the content arrives. A slide whose
title fades in has nothing to hold the eye for 200ms, which reads as a stall.
Everything *below* the header sequences.

**2. Order is reading order, and reading order is speaking order.** Left to
right, top to bottom — except where the argument has its own direction, and
then follow the argument:

- A stack of layers builds **bottom to top**, because you cannot stand on a
  floor that is not there. Its delays therefore run *backwards* against the
  markup.
- Pricing tiers reveal the cheap tier, then the expensive one, then the
  **recommended** one last, so the slide arrives at the recommendation.
- A decision table reveals criteria top-down but leaves a **longer beat**
  before the recommendation row, so the verdict does not land while the room
  is still reading the evidence.
- A 2×2 plots the sweet-spot candidate first and the unflattering one
  **last**, so the slide arrives at the awkward dot rather than opening on it.

**3. The timing scale.** Lead-in **200ms** — never 0, the slide transition is
still settling, and never more than ~300ms, or the slide looks broken on
arrival. Then step by how many items there are:

| Items | Step | Example |
|---|---|---|
| 2–4 blocks | 260–320ms | `two-column`, a case study |
| 3–5 cards | 160–220ms | `offerings`, `stat-row` |
| 6–8 rows | 110–130ms | a decision table |
| a table, 15+ rows | 50–95ms | a process table, a timed schedule |
| a trailing caption | +300ms after the last item | a footer line under the payload |

**Total under ~1.5s** for a normal slide. The transition itself is 0.55s, so
items overlap by design — that is what makes it read as one movement rather
than a queue. Anything past ~2s finishes after you have stopped talking about
it, and a transcript or a diagram that runs to 5s (a terminal replay, a
chart drawing its line) must be *narrated over*, not watched in silence.

**4. Everything gets a delay, including the last line.** The most common
defect in this repo was a closing footer line left un-animated, so the
punchline was on screen before the argument. If it is below the header, it
sequences.

**5. Subtle. 14px and 0.55s, and no other kind of motion.** No sliding in from
the side, no scale, no bounce, nothing with a different curve. The shared
transition is the only vocabulary; a slide that invents its own reads as a
different deck. Retune it in `.reveal .auto-reveal` in `styles.css`, once, for
everything.

## Numbers that count up

Put `data-count-to="40"` on an element **that holds only the digits** and it
counts from 0 as its reveal fires:

```html
<div class="stat-num"><span data-count-to="40">40</span><span class="stat-unit">%</span></div>
```

- **Only the digits.** Counting writes `textContent`, which destroys child
  elements. On the `.stat-num` itself, the `.stat-unit` span is wiped on the
  first frame and comes back as plain text — full size, full colour — on the
  last.
- **Write the final value in the markup**, formatted however it should end up.
  It is cached and restored verbatim on the last frame, so print and the
  overview grid show the real thing.
- `data-count-from` sets the start; `data-count-suffix` appends a character
  that lives in the same text node.
- **Do not count to zero.** "0 new systems bought" counting down reads as the
  opposite of the point. Leave a zero static.

## What must never animate

- **The mark on the cover and the outro** (`.cover-mark`), and the corner
  mark on every other slide. They are the frame, not content: the slide
  arrives with them.
- **Anything another runtime already moves.** A bar that fills, a card that
  travels between slides, a countdown: they fight the reveal for the same
  property (`opacity`, `transform`). Let the one runtime own it and say so
  in the slide's comment. If something has to appear when a card *first*
  arrives, use a CSS **animation** on it rather than `.auto-reveal`: an
  animation needs nothing from the reveal runtime.
- **A brief that has to hold for a whole exercise** without you in the
  room. Static is correct.
- **A social feed or a marquee.** They are already in motion.

## The three traps

**A component that dims itself will clobber the reveal.** `.auto-reveal` is
scoped `.reveal .auto-reveal` (0,2,0) precisely so it beats a single-class
`opacity` rule, which a dimmed component usually has. The symptom is not a missing
animation, it is **an element that is already there when the slide arrives**:
a roadmap's deferred phase at `opacity: .62`, a dimmed layer at `.5`, a
typing-indicator bubble at `.7` — that last one shipped in a client deck. If you write a rule that dims something, give it `--ar-opacity`
with the same value, so it can still be sequenced and still lands at its own
level rather than snapping to full:

```css
.phase--later { opacity: 0.62; --ar-opacity: 0.62; }
```

**An element whose transform is already doing a job needs
`.auto-reveal--still`.** The rise writes `translateY`, which drags an
absolutely-positioned element off its own coordinate — a `.matrix-dot` centres
with `translate(-50%,-50%)`, an `.ocr-box` is positioned against its figure, a
rotated axis label is rotated. `--still` fades without touching transform.

**Nothing may outlive its slide.** When you move on, the old slide is hidden
at once and the new one fades in. Anything on the old slide that animates
its own way out stays on screen by itself, over the next slide's entrance:
the built median line on a chart stood alone for 200ms after the rest of
its slide had gone. The cause is a `transition` that includes
`visibility` — `transition: all`, as Reveal gives every `.fragment` — because
visibility stays `visible` until a transition to `hidden` ends.
`styles.css` turns transitions off for fragments on any slide that is not
the present one, so fragments are covered. For your own CSS:

- Transition the properties you mean (`opacity`, `transform`), never `all`
  or `visibility`.
- If something must animate *out* (a highlight that fades), scope the rule
  to the present slide, `section.present .thing`, so leaving the slide
  stops it.
- To check: build the slide fully, go to the next slide, and watch the
  first frames, or slow it down in DevTools (Animations panel, 10%).

## Both finished states

`html.show-all` — the overview grid and print — pins every reveal to its
finished state. **Any new `.auto-reveal` override with more than one class
must be guarded with `html:not(.show-all)`**, or it beats that pin and the
content stays invisible in both the grid and the PDF. This holds for
`shared/project.css` too: a row fade there needs the same guard.

The pin itself is `html.show-all .reveal .auto-reveal` (0,3,1), scoped that
far deliberately: the resting rule is (0,3,0), and a shorter pin lost to it —
which would have left every faded-in element 14px low on every printed page.
Not invisible, and therefore invisible to the fold sweep too.
