# two-column

*Two columns — Examples.* Paste from `shared/slides/two-column.html`.

> GENERATED — do not edit. The guidance below is the comment at the top of
> `shared/slides/two-column.html`, and the example is that file's markup. To change
> anything here, edit the partial and run `node tools/build-slide-docs.js`.
> Routing (use / avoid / instead) lives in `tools/build-slide-docs.js`.

## Use when

A point on the left, its evidence or picture on the right.

## Do not use when

For two competing options — it reads as one argument, not a choice.

## Use instead

- [`offerings`](offerings.md) — for three peers side by side

## Hard limits

- headlines auto-scale in narrow columns; check the render

Every slide is 1280x720 and overflow is silent. See [LESSONS.md](LESSONS.md#the-fold).

## Guidance

```text
50/50: the argument on one side, what supports it on the other.

THE EYEBROW AND THE HEADLINE DO NOT ANIMATE, and that is the convention
across this library: headline furniture is there when the slide arrives,
the payload builds. So the point is readable the instant you land, and the
reasoning then the consequences arrive under it — which is the order you
say them in anyway.

The 240ms step against the 800ms fade means the four items overlap rather
than queue: the whole slide settles in about a second. Raise the step if a
line deserves to be read alone before the next one lands; do not raise it
past the fade or the build turns into a list being read to the room.

LEFT IS THE ARGUMENT, RIGHT IS THE EVIDENCE. Same reading order as
an image beside an argument, and for the same reason.

.two-col--wide-right MAKES IT 2:3 for a wide picture beside a short
list — a before/after composite whose labels must still read. Three
short items on the left at most.

A TALL, NARROW IMAGE DOES NOT WORK HERE. Half a slide scales a 1:3 crop
down to about a third of native, which is where its labels stop reading —
and an unreadable screenshot is decoration. Give it a slide of its own,
or make the point in type.
```

## Example

```html
<section data-transition="fade" data-auto-reveal-start="260" data-auto-reveal-step="240">
  <div class="two-col">
    <div>
      <p class="eyebrow">Why this matters</p>
      <h2>AI changes the shape of a delivery team</h2>
      <p class="auto-reveal">When agents take on the boilerplate, senior judgement becomes the bottleneck &mdash; not typing. That shifts how we staff, estimate, and review.</p>
    </div>
    <div>
      <ul class="agenda-list">
        <li class="auto-reveal"><span class="agenda-num">&rarr;</span> Fewer, more senior engineers</li>
        <li class="auto-reveal"><span class="agenda-num">&rarr;</span> Shorter feedback loops</li>
        <li class="auto-reveal"><span class="agenda-num">&rarr;</span> Higher review bar</li>
      </ul>
    </div>
  </div>
</section>
```

## Classes used

`.agenda-list` `.agenda-num` `.auto-reveal` `.eyebrow` `.two-col`

## Tags

`argument` `layout`
