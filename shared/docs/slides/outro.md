# outro

*Closing / contact — The frame.* Paste from `shared/slides/outro.html`.

> GENERATED — do not edit. The guidance below is the comment at the top of
> `shared/slides/outro.html`, and the example is that file's markup. To change
> anything here, edit the partial and run `node tools/build-slide-docs.js`.
> Routing (use / avoid / instead) lives in `tools/build-slide-docs.js`.

## Use when

The deck closes: a last line, and where to find you.

## Do not use when

As the ask. It gives an address, not a decision.

## Use instead

- [`catchphrase`](catchphrase.md) — when the last word is a statement, not contact details

## Hard limits

- the last <section> by convention; + Slide keeps it last
- real contact details or example.com — never invented ones

Every slide is 1280x720 and overflow is silent. See [LESSONS.md](LESSONS.md#the-fold).

## Guidance

```text
The closing slide: a last line, and where to find you.

THE LAST SLIDE, BY CONVENTION. It stays up while people ask questions,
so it carries what they need to follow up — and the theme's mark,
larger, in place of the small corner mark the other slides carry
(hidden on .slide-outro, as on .slide-cover). + Slide and skipping a
slide keep it last.

THE PIECES:
  .slide-outro       on the <section>
  .cover-mark        the theme's wordmark, as on the cover
  .outro-tagline     one line: a thank-you, or the ask
  .outro-contact     links with an icon each — mailto:, tel:, a site
  .outro-address     the small print

REAL DETAILS OR PLACEHOLDERS, NEVER INVENTED ONES. A project replaces
this partial with its own (a file of the same name in a folder listed
in decks.json "partials") holding the real tagline and contact
details; until then hello@example.com stays and says it is an example.

Scope a link colour you add to `.reveal .outro-contact a`: Reveal ships
`.reveal a` at (0,1,1), which beats a bare single-class rule and renders
links browser-blue.
```

## Example

```html
<section class="slide-outro" data-transition="fade">
  <div class="cover-mark" role="img" aria-label="Logo"></div>
  <p class="outro-tagline">Thank you. Questions, and where to find us.</p>
  <div class="outro-contact">
    <a href="mailto:hello@example.com">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 4L12 13L2 4"/></svg>
      hello@example.com
    </a>
    <a href="tel:+15550100">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
      +1 555 0100
    </a>
  </div>
  <p class="outro-address">Example Co &middot; 1 Main Street &middot; Springfield</p>
</section>
```

## Classes used

`.cover-mark` `.outro-address` `.outro-contact` `.outro-tagline` `.slide-outro`

## Tags

`frame` `closing`
