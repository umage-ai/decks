# section-divider

*Section divider — Examples.* Paste from `shared/slides/section-divider.html`.

> GENERATED — do not edit. The guidance below is the comment at the top of
> `shared/slides/section-divider.html`, and the example is that file's markup. To change
> anything here, edit the partial and run `node tools/build-slide-docs.js`.
> Routing (use / avoid / instead) lives in `tools/build-slide-docs.js`.

## Use when

Start a chapter, and give an agenda somewhere to land.

## Do not use when

Between every slide. A divider per three slides is noise.

## Use instead

- [`catchphrase`](catchphrase.md) — when the chapter has a thesis rather than a title

## Hard limits

- the id must match an agenda link exactly
- .accent-rule is optional

Every slide is 1280x720 and overflow is silent. See [LESSONS.md](LESSONS.md#the-fold).

## Guidance

```text
Section divider: use between chapters of a longer deck.

THE id IS THE AGENDA'S LANDING POINT. An agenda (INSPIRATION.md) links each item to a
section by id, live and as a real internal link in the exported PDF, and
this is where those links land. Change the id to match the href on the
agenda item — kebab-case the section title and it stays readable in the
PDF's link table.

If the deck has no agenda, the id costs nothing and can stay. If you keep
the agenda but rename a section, change BOTH: a link with no matching id
fails silently, with nothing happening on click and no error anywhere.

Any slide can be a landing point, not just a divider — a catchphrase slide
opening a demo works the same way. The id goes on the <section>.

.accent-rule IS THE UNDERLINE, AND IT IS OPTIONAL. A short heavy brand
bar under the heading — one div, no content, and it stops a centred h2
from floating in the middle of an empty slide. It is sized in rem, not
as a percentage of the text, so it reads the same under a short title
and a long one. Drop it if the deck's dividers carry a subhead instead;
both together is one thing too many. .accent-rule--left kills the auto
margin for a left-aligned block — and note the auto margins work here
only because it is a <div>: on a <p>, Reveal's own `.reveal p` rule at
(0,1,1) beats a bare class and silently eats the centring.
```

## Example

```html
<section class="slide-divider" id="how-we-work" data-transition="fade">
  <div class="section-num">CHAPTER 02</div>
  <h2>How we work</h2>
  <div class="accent-rule auto-reveal" data-auto-reveal-delay="420"></div>
</section>
```

## Classes used

`.accent-rule` `.auto-reveal` `.section-num` `.slide-divider`

## Tags

`transition` `navigation`
