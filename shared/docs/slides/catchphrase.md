# catchphrase

*Statement — Examples.* Paste from `shared/slides/catchphrase.html`.

> GENERATED — do not edit. The guidance below is the comment at the top of
> `shared/slides/catchphrase.html`, and the example is that file's markup. To change
> anything here, edit the partial and run `node tools/build-slide-docs.js`.
> Routing (use / avoid / instead) lives in `tools/build-slide-docs.js`.

## Use when

Turn a corner: one statement, large, with the room looking up.

## Do not use when

To carry an argument. Two paragraphs of .sub overflow the fold.

## Use instead

- [`two-column`](two-column.md) — when the point needs supporting detail beside it

## Hard limits

- h1 two lines max, break manually with <br>
- .sub under ~12 words

Every slide is 1280x720 and overflow is silent. See [LESSONS.md](LESSONS.md#the-fold).

## Guidance

```text
Hero catchphrase: eyebrow + big headline + fading sub-line.

The turn-the-corner slide, and the most-copied partial here. It works
by being almost empty: the room stops reading and looks up. That only
holds if the headline is short enough to take in at a glance, so every
rule below is about resisting the urge to put more on it.

THE PIECES:
  .slide-catchphrase   on the <section>
  .eyebrow             the small line above
    .eyebrow--brand    brand-coloured. Use it on the SIDE OF A COMPARE
                       you want the room to prefer — on a two-column
                       "old way / new way" slide, tipping the eyebrow
                       tips the whole slide without a word of copy.
                       One per slide; two and it tips nothing.
  <h1>                 the headline; <span class="brand"> to accent
  .sub.auto-reveal     the line underneath, fading in after it

TWO LINES OF H1, AND KEEP THE BREAK MANUAL. ~80px per line. Use <br>
where you want the line to turn rather than letting it wrap: a headline
that breaks differently at a different projector aspect is the one
thing that makes this slide look unconsidered.

THE SUB IS ONE SHORT PARAGRAPH — UNDER ~12 WORDS IS SAFE, ~37px per
line, wrapping at 600px. Two paragraphs joined with <br><br> overflow
the fold. If it needs two paragraphs it is not a catchphrase; it is a
two-column slide.

IT CAN BE AN AGENDA LANDING POINT. Put the section's id on the
<section> exactly as section-divider.html does — a catchphrase opening
a chapter works the same way, and reads better than a divider when the
chapter has a thesis rather than a title.
```

## Example

```html
<section class="slide-catchphrase" data-transition="fade">
  <p class="eyebrow">Product update &middot; Q3</p>
  <h1>Ship the boring parts<br><span class="brand">faster</span></h1>
  <p class="sub auto-reveal">Three changes to how we deliver, starting Monday.</p>
</section>
```

## Classes used

`.auto-reveal` `.brand` `.eyebrow` `.slide-catchphrase` `.sub`

## Tags

`statement` `transition`
