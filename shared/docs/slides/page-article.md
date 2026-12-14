# page-article

*Article, in columns — Handout pages.* Paste from `shared/slides/page-article.html`.

> GENERATED — do not edit. The guidance below is the comment at the top of
> `shared/slides/page-article.html`, and the example is that file's markup. To change
> anything here, edit the partial and run `node tools/build-slide-docs.js`.
> Routing (use / avoid / instead) lives in `tools/build-slide-docs.js`.

## Use when

A handout page: a heading, a standfirst and running text in columns.

## Do not use when

In a 16:9 deck — it is an A4 page (data-format="a4").

## Use instead

- [`two-column`](two-column.md) — in a 16:9 deck

## Hard limits

- paper formats only
- text is cut at the bottom margin, never continued

Every A4 page is 1280x1810 (landscape 1280x905) and overflow is silent: a page that is too full is cut at its bottom margin, never continued. See [LESSONS.md](LESSONS.md#the-fold).

## Guidance

```text
Page: a heading, a standfirst and running text in columns.

PAPER FORMATS ONLY. The workhorse page of a handout: an argument you
want someone to read at their desk afterwards, not to watch.

THE PIECES:
  .page-head          eyebrow, <h2>, .page-lede — the page's own header
  .page-cols          a text frame that flows into columns, the way a
                      Publisher frame does. --2 (default) or --3
  .page-text          body copy: 21px, left-aligned, the deck's line
                      height. Put it on the frame, not on each <p>
  <h4> inside it      a run-in subheading; it never strands at the
                      foot of a column (break-after: avoid)
  .page-pull          a pull quote that spans every column

TEXT FLOWS WITHIN THE FRAME, NOT BETWEEN PAGES. Columns balance inside
this page; whatever does not fit is CUT at the bottom margin exactly like
a slide past its fold. There is no overflow onto the next page — put the
rest on a second page-article. `node tools/check.js --visual` measures it.

BUDGET AT A4: the head costs ~330px with a two-line lede. Two columns
then hold roughly 650 words; three narrower columns about the same, set
smaller. On a4-landscape halve that.

ONE PULL QUOTE PER PAGE, placed between paragraphs. It breaks the
columns, so the text above it balances on its own before the text
below starts.
```

## Example

```html
<section>
  <header class="page-head">
    <p class="eyebrow">01 &middot; Where we are</p>
    <h2>The starting point</h2>
    <p class="page-lede">Three teams, one shared inbox and a process nobody has written down. Before anything was automated, we mapped what actually happens to a case between arrival and answer.</p>
  </header>
  <div class="page-cols page-text">
    <p>Every case arrives the same way: an email to the shared inbox, read by whoever gets to it first. From there it splits. Routine questions are answered from memory, the rest are forwarded to a specialist who may or may not be in that week.</p>
    <p>Nothing about this is broken in the sense of failing. Cases get answered. What it costs is time that never shows up on a report: the reading, the re-reading, the forwarding and the chasing.</p>
    <h4>What we measured</h4>
    <p>Over two weeks we followed thirty cases end to end and timed each step. The answer itself took on average four minutes. Everything around it took forty.</p>
    <p>The forty minutes are where an assistant earns its place: sorting what arrives, gathering the facts a specialist needs before they open the case, and drafting the routine replies for a person to approve.</p>
  </div>
  <blockquote class="page-pull">The answer took four minutes. Everything around it took forty.</blockquote>
  <div class="page-cols page-text">
    <h4>What we did not touch</h4>
    <p>Decisions stay with people. Anything that commits money, changes a contract or speaks for the company is drafted, never sent. That line was drawn on day one and it has not moved.</p>
    <p>We also left the inbox itself alone. The assistant reads from it and writes drafts beside it, so nobody had to learn a new tool to get the benefit.</p>
    <h4>What it means for the next phase</h4>
    <p>The pilot answered the question it was set up to answer. The next one is about scale: the same pattern on the two other inboxes, with the measurement running from the first day rather than added afterwards.</p>
  </div>
</section>
```

## Classes used

`.eyebrow` `.page-cols` `.page-head` `.page-lede` `.page-pull` `.page-text`

## Tags

`paper` `format`
