# stat-row

*Stat row — Examples.* Paste from `shared/slides/stat-row.html`.

> GENERATED — do not edit. The guidance below is the comment at the top of
> `shared/slides/stat-row.html`, and the example is that file's markup. To change
> anything here, edit the partial and run `node tools/build-slide-docs.js`.
> Routing (use / avoid / instead) lives in `tools/build-slide-docs.js`.

## Use when

An outcome, stated: three or four numbers and nothing else.

## Do not use when

For a table of figures. Eight numbers are a dashboard nobody reads.

## Use instead

- [`offerings`](offerings.md) — when each figure needs a paragraph

## Hard limits

- three or four figures
- every figure has a .stat-sub saying what it is measured against

Every slide is 1280x720 and overflow is silent. See [LESSONS.md](LESSONS.md#the-fold).

## Guidance

```text
Three numbers, and nothing else on the slide.

An outcome, stated. This is the highest reuse-per-minute layout in the
library and the easiest one to ruin: its power is entirely in how few
numbers are on it. Three numbers are a claim the room can hold; eight
are a dashboard, and a dashboard on a projector is read by nobody and
remembered by no one.

THE PIECES:
  .stat-row      the row; wraps, so 3 or 4 across
  .stat          one figure
    --brand      lifts it to the accent colour. Use once.
  .stat-num      the number; .stat-unit inside it for %, ×, h, kr
  .stat-label    what it measures, uppercase
  .stat-sub      the qualifier underneath

THE .stat-sub IS NOT OPTIONAL. A number with no denominator invites
exactly the question you least want — "over what period?", "compared to
what?" — and answering it from the floor sounds defensive. Four words
under the figure answers it before it is asked, and the room reads the
number as measured rather than claimed.

ONE --brand, AND MAKE IT THE ONE THEY SHOULD REPEAT. Whoever was in the
room will quote one figure to a colleague afterwards. Decide which, and
make it the accented one.

PREFER A HONEST SMALL NUMBER TO A BIG VAGUE ONE. "3 systems" beats
"significant integration coverage"; 40% with a stated baseline beats 10×
with none. Anyone senior discounts an unqualified multiple on sight.

THE FIGURES COUNT UP. Put data-count-to on an element holding ONLY
the digits — a bare <span> inside the .stat-num, never the .stat-num
itself. The runtime writes textContent while counting, which destroys
child elements: put it on the .stat-num and the .stat-unit span is
wiped on the first frame and comes back as plain text, at full size
and full colour, on the last. The shared reveal runtime counts it from
0 as the tile fades in — the order is the reveal order, so nothing
extra needs sequencing. Write
the FINAL value as the text content, formatted however it should end
up; it is restored verbatim on the last frame, and print and the
overview grid show it untouched because the runtime does not run
there. A figure that is already a word ("0 new systems") should be
left alone: counting to zero is a countdown, which reads as the
opposite of the point.

THREE OR FOUR ACROSS. At four, keep .stat-label to two words — the
column is 15rem and a three-word label wraps to three lines and drags
the row's baseline apart.

INVENT THEM, OR CITE THEM. Never leave a real client's figures in
shared/. If you are quoting a real engagement in a deck, put the client
and the period in the .stat-sub — a number you are willing to attribute
is worth several you are not.
```

## Example

```html
<section data-transition="fade">
  <p class="eyebrow">What changed</p>
  <h2>After eight weeks.</h2>
  <div class="stat-row">
    <div class="stat auto-reveal" data-auto-reveal-delay="200">
      <div class="stat-num"><span data-count-to="40">40</span><span class="stat-unit">%</span></div>
      <p class="stat-label">Less handoff time</p>
      <p class="stat-sub">Measured on the same 30 cases, before and after</p>
    </div>
    <div class="stat stat--brand auto-reveal" data-auto-reveal-delay="520">
      <div class="stat-num"><span data-count-to="6">6</span><span class="stat-unit"> wks</span></div>
      <p class="stat-label">To production</p>
      <p class="stat-sub">First workflow live, not a demo</p>
    </div>
    <div class="stat auto-reveal" data-auto-reveal-delay="840">
      <div class="stat-num">0</div>
      <p class="stat-label">New systems bought</p>
      <p class="stat-sub">Built against what was already there</p>
    </div>
  </div>
</section>
```

## Classes used

`.auto-reveal` `.eyebrow` `.stat` `.stat--brand` `.stat-label` `.stat-num` `.stat-row` `.stat-sub` `.stat-unit`

## Tags

`evidence` `numbers`
