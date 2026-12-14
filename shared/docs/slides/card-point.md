# card-point

*Point card — Social cards.* Paste from `shared/slides/card-point.html`.

> GENERATED — do not edit. The guidance below is the comment at the top of
> `shared/slides/card-point.html`, and the example is that file's markup. To change
> anything here, edit the partial and run `node tools/build-slide-docs.js`.
> Routing (use / avoid / instead) lives in `tools/build-slide-docs.js`.

## Use when

A social card carrying one point: a number, a statement, two lines of why.

## Do not use when

In a 16:9 deck — it is a 640px card (data-format="carousel").

## Use instead

- [`stat-row`](stat-row.md) — in a 16:9 deck

## Hard limits

- social formats only
- body under ~30 words

Every carousel card is 640x800 (square 640x640, story 540x960) and overflow is silent. See [LESSONS.md](LESSONS.md#the-fold).

## Guidance

```text
Social: one point per card — a number, a statement, two lines of why.

SOCIAL FORMATS ONLY (carousel, square, story). The middle cards of a
carousel. One idea per card: people swipe, they do not read paragraphs.

THE PIECES:
  .card-frame        the frame
  .card-num         the card's number, large, in the brand colour.
                      A figure ("40%") works here too
  <h2>                the statement, set at 44px: two or three lines
  .card-body        at most two short sentences
  .card-foot        wordmark left, "n / total" right — the runtime's
                      page counter is NOT used on social cards, write it

KEEP THE BODY UNDER ~30 WORDS. At 640px the body is 24px, which is about
what a phone shows at the size people hold it. More than that and it
becomes a slide someone has to zoom into.

ON "square" (640x640) DROP .card-body or the <h2>'s third line; the
card is 160px shorter. On "story" (540x960) there is room to spare —
leave it, do not fill it.
```

## Example

```html
<section class="card-frame" data-folio="off">
  <p class="card-num">01</p>
  <h2>Nobody had written the process down.</h2>
  <p class="card-body">So we followed thirty cases and timed every step. The map we drew is now the team's own documentation.</p>
  <div class="card-foot">
    <div class="card-mark" role="img" aria-label="Logo"></div>
    <span>2 / 4</span>
  </div>
</section>
```

## Classes used

`.card-body` `.card-foot` `.card-frame` `.card-mark` `.card-num`

## Tags

`social` `format`
