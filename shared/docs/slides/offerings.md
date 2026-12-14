# offerings

*Three cards — Examples.* Paste from `shared/slides/offerings.html`.

> GENERATED — do not edit. The guidance below is the comment at the top of
> `shared/slides/offerings.html`, and the example is that file's markup. To change
> anything here, edit the partial and run `node tools/build-slide-docs.js`.
> Routing (use / avoid / instead) lives in `tools/build-slide-docs.js`.

## Use when

Three peers side by side: three services, three reasons, three options.

## Do not use when

When one leads to the next — that is a process, not a menu.

## Use instead

- [`stat-row`](stat-row.md) — when each card would only hold a number

## Hard limits

- three cards, one row
- three lines of body per card at most

Every slide is 1280x720 and overflow is silent. See [LESSONS.md](LESSONS.md#the-fold).

## Guidance

```text
Three numbered cards. The canonical "what we do" slide.

Any three-way split where the parts are PEERS: three services, three
workstreams, three reasons. The numbers imply order, so if the three
really are sequential this is fine — but if one leads to the next, a
chain of steps says so better (see INSPIRATION.md) and this slide gets
misread as a menu.

THE PIECES:
  .offerings-grid   three across; one row only
  .offering-card    one card
  .num              the number tag — 01, 02, 03
  <h3>              the name
  <p>               three lines at most

THREE. Not four. The grid is built for three across and a fourth wraps
onto a second row alone, which reads as an afterthought. Four peers is
four tiles in a row (INSPIRATION.md); more than four is two slides.

~220px PER ROW, and reserve ~140px above for the eyebrow and h2. A
four-line card body pushes the row past the fold.

NAME THE OFFERING FROM THE CLIENT'S SIDE. "Delivery" is what we
call it; "a team that builds the fix with yours, and yours keeps it"
is what they buy. The h3 may carry our name for it only if the
paragraph immediately translates.
```

## Example

```html
<section data-transition="fade">
  <p class="eyebrow">What we offer</p>
  <h2>Three core areas</h2>
  <div class="offerings-grid">
    <div class="offering-card auto-reveal" data-auto-reveal-delay="200">
      <div class="num">01</div>
      <h3>Discovery</h3>
      <p>Two weeks with your team to map the work, find the bottleneck and size the fix.</p>
    </div>
    <div class="offering-card auto-reveal" data-auto-reveal-delay="420">
      <div class="num">02</div>
      <h3>Delivery</h3>
      <p>A small team that builds the fix with yours &mdash; in production, measured, documented.</p>
    </div>
    <div class="offering-card auto-reveal" data-auto-reveal-delay="640">
      <div class="num">03</div>
      <h3>Support</h3>
      <p>A standing hour a week after launch, until your team no longer needs it.</p>
    </div>
  </div>
</section>
```

## Classes used

`.auto-reveal` `.eyebrow` `.num` `.offering-card` `.offerings-grid`

## Tags

`argument` `cards`
