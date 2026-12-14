# cover

*Cover — The frame.* Paste from `shared/slides/cover.html`.

> GENERATED — do not edit. The guidance below is the comment at the top of
> `shared/slides/cover.html`, and the example is that file's markup. To change
> anything here, edit the partial and run `node tools/build-slide-docs.js`.
> Routing (use / avoid / instead) lives in `tools/build-slide-docs.js`.

## Use when

The deck opens: what the talk is and who is giving it.

## Do not use when

Mid-deck. A chapter start is a section-divider.

## Use instead

- [`section-divider`](section-divider.md) — to open a chapter rather than the talk

## Hard limits

- h1 two lines max, broken by hand
- names and dates are real or absent — never invented

Every slide is 1280x720 and overflow is silent. See [LESSONS.md](LESSONS.md#the-fold).

## Guidance

```text
The cover: the theme's mark, the talk's title, who is giving it.

THE FIRST SLIDE, BY CONVENTION, NOT BY RULE. Nothing in the runtime
depends on it being first; it is simply what a room should see while
people find their seats, so it says what the talk is and who is
giving it, and nothing else.

THE PIECES:
  .slide-cover     on the <section>. On it, and on .slide-outro, the
                   small corner mark every other slide carries is
                   hidden: this slide shows the mark itself, larger
  .cover-mark      the theme's wordmark (its mark-white.svg /
                   mark-ink.svg), sized by the theme's --mark-size.
                   Empty: the theme draws it, so a theme switch needs
                   no edit here
  .eyebrow         the occasion: an event, a client, a date
  <h1>             the title; <span class="brand"> to accent a word
  .cover-meta      the presenter (or presenters) and the date

LEFT-ALIGNED, ON PURPOSE. A centred title card reads as a poster; set
on the left it reads as the first page of an argument, and it lines up
with every eyebrow and headline that follows.

TWO LINES OF H1 AT MOST, broken by hand with <br>. A title that needs
three lines is a title plus a subtitle: put the second half in the
eyebrow or the meta line.

THE PEOPLE ARE REAL OR THEY ARE ABSENT. Names, roles and dates come
from the project's own instructions (CLAUDE.md / AGENTS.md) or the
user — never invented.
```

## Example

```html
<section class="slide-cover" data-transition="fade">
  <div class="cover-mark" role="img" aria-label="Logo"></div>
  <p class="eyebrow">Quarterly review &middot; March 2026</p>
  <h1>A year of <span class="brand">fewer handoffs</span></h1>
  <p class="cover-meta">Alex Example &middot; Head of Delivery</p>
</section>
```

## Classes used

`.brand` `.cover-mark` `.cover-meta` `.eyebrow` `.slide-cover`

## Tags

`frame` `opener`
