# quote

*Pull quote — Examples.* Paste from `shared/slides/quote.html`.

> GENERATED — do not edit. The guidance below is the comment at the top of
> `shared/slides/quote.html`, and the example is that file's markup. To change
> anything here, edit the partial and run `node tools/build-slide-docs.js`.
> Routing (use / avoid / instead) lives in `tools/build-slide-docs.js`.

## Use when

Borrowed authority: one sentence, someone else’s, at full size.

## Do not use when

With a famous technologist nobody in the room reports to.

## Use instead

- [`catchphrase`](catchphrase.md) — when the sentence is ours

## Hard limits

- ONE sentence
- always attribute precisely
- never invent a quote

Every slide is 1280x720 and overflow is silent. See [LESSONS.md](LESSONS.md#the-fold).

## Guidance

```text
One sentence, someone else's, at full size.

Borrowed authority, and the fastest way to change the temperature of a
room. It works best when the quote is from someone the CLIENT respects
rather than someone we do — an operator in their own industry beats a
famous technologist — and best of all when it is from someone in the
room, said on an earlier call. A quote from the person you are
presenting to, attributed, is the strongest single slide in any deck.

THE PIECES:
  .slide-quote     on the <section>
  <blockquote>     the quote; no quotation marks, the styling is the mark
  .attribution     who said it

ONE SENTENCE. The type is large deliberately, and a three-sentence
quote at this size either overruns the fold or has to be shrunk until
it is no longer a pull quote. If the passage needs three sentences it
is a .subhead somewhere else.

ALWAYS ATTRIBUTE, AND ATTRIBUTE PRECISELY. "A client" is worth nothing;
"Head of Operations, on our first call" is worth the slide. Never
invent or paraphrase a quote and attribute it to a real person —
including in a draft, because drafts get shown.

THE BOX CAME OFF IN SEP 2026. It used to sit in a bordered card; the
quote reads louder without one. Do not put it back.
```

## Example

```html
<section class="slide-quote" data-transition="fade">
  <blockquote>The best way to predict the future is to invent it.</blockquote>
  <p class="attribution auto-reveal" data-auto-reveal-delay="700">Alan Kay</p>
</section>
```

## Classes used

`.attribution` `.auto-reveal` `.slide-quote`

## Tags

`evidence` `credibility`
