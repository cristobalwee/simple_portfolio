# Route transitions

Navigation uses Astro's `<ClientRouter />` (View Transitions API, with a plain
swap fallback). The site never does a full page load after the first one.

## The choreography

**Forward (canvas → detail)**

1. Visitor clicks an island. `morph.claim()` names that island's image
   `work-<slug>` (only if it's on screen).
2. Before the old snapshot, the loader waits for the detail page HTML
   (usually prefetched — islands use `data-astro-prefetch="viewport"`) and
   decodes the hero image (cached already; costs ~nothing) so the new side
   never paints blank.
3. Old root fades out quickly (240ms). The named image morphs from its island
   rect to the detail hero rect (`--dur-morph`, `--ease-morph`).
4. The new root is shown immediately; its content uses `.reveal` /
   `.reveal-fade` with a base delay so it staggers in just behind the morph.

**Back (detail → canvas)** — close button, Escape, or browser back

1. If the canvas is the previous history entry, close calls `history.back()`
   (clean history, direction "back"); otherwise it navigates to `/`.
2. Inside `astro:after-swap`, the canvas mounts synchronously with the saved
   camera, then claims the island name if that island is visible.
3. Detail fades out, the hero morphs back onto its island, the canvas fades in.

Choreography CSS lives in `src/styles/transitions.css`, scoped to
`html[data-astro-transition]` so other view transitions (theme switch) keep
the UA cross-fade.

## Altitude (writing ↔ world ↔ about)

Routes have a depth (`depthOf` in `src/lib/world.ts`): **sky** −1
(`/writing/*`, an opaque rounded sheet over the blurred world), **world** 0
(the canvas; work details sit on it), **deep** +1 (`/about/`, beneath it).
Navigations that touch sky or deep are choreographed by depth instead of the
morph; world ↔ work detail stays the morph's alone. Everything here eases in
and out (`--ease-altitude`) and takes its time (`--dur-altitude`).

- **Down** (to a deeper level): the level you leave rushes past the camera,
  and the next one rises out of the distance (`alt-rise`, `alt-approach`).
- **Up**: the level you leave falls away (`alt-fall`), and the next settles
  down from above (`alt-settle`).
- **The sky is the exception: it's snappy.** The sheet snaps into focus like
  a lens finding it — fade, blur and scale (`--focus-scale`) resolving
  together on a steep in-out that builds, then snaps (`focus-in`,
  `--dur-focus`, `--ease-focus`) — and goes back out of focus the same way
  when it leaves (`focus-out`). Nothing inside it animates on its own. The
  world behind recedes and blurs on the same quick timing. Writing routes
  have no menu; it fades out as the sheet arrives and back in after.
- **Level** (between writing posts): the sheet and its post list stay; only
  the article swaps (a 200ms fade).

World → about is a **sequence**, not a cross-fade:

1. The origin goes back out of focus (fade + blur), last section first
   (Hero CSS).
2. The islands on screen fizz away, one by one in a shuffled order with a
   short, slightly irregular gap (`stagger()` in `canvas/index.ts`,
   Island/Tag CSS): a small lift toward the camera, with the fade finished
   well before the lift. Their pointers go with them.
3. Only then does the page swap: about zooms up out of the dark and its text
   rises in behind.

Steps 1–2 are **live exits** that play before the old snapshot is taken:
the page sets `data-exit` on a root and calls `holdFor(e, root, lead)`
(`altitude.ts`), which waits for that root's `exit-*` animations while the
next page loads. **There must be no pause between levels**: `lead` hands
over before the exits' invisible or near-still tail (islands are gone at
the halfway mark of their lift), the near-empty old snapshot clears in
420ms with an ease-out, and the arrival uses `--ease-arrive`, which moves
from its first frame. An in-out ease on either side of the swap reads as
dead air. About does the same on the way out (its text sinks first).
Coming back up from about is a **landing**, the same routine as the first
load (`land()` in `canvas/index.ts`): islands condense in a shuffled
stagger, each pointer pops as its island lands, the origin comes into focus
section by section meanwhile, the HUD comes last.

`src/scripts/altitude.ts` writes onto `<html>`, before the old snapshot and
again in `after-swap`:

- `data-altitude` (`down|up|level`), `data-alt-from` (`sky|world|work|deep`)
- `data-alt-keep` when the world is on both sides
- `data-alt-phase`: `out` on the page being left, `in` on the arriving one.
  **Every live arrival rule must require `in`**: the old page carries the
  same direction while it exits. (Without it, the world→sky-return rule
  matched the outgoing world on the way to about and shrank and blurred the
  scene for a moment before anything else happened.)

Mechanics:

- Departures are **snapshots drawn on top** (`::view-transition-old(root)`
  gets `z-index: 1`, blending is `normal`). Arrivals are **live keyframes** in
  the new page, gated on the attributes, so they can stagger.
- With `data-alt-keep`, the persisted world (and its blur haze,
  `.canvas__haze`) animates live from exactly the pose the old snapshot
  shows, so that snapshot is hidden outright. The blur lives in the canvas
  for this reason: a `backdrop-filter` element can't be captured on its own.
- The sheet (`Sky.astro`) is named `sky` on every writing route, so it
  enters/leaves as one piece (`:only-child` picks enter vs. leave). Its
  group never moves. The close button inside it is `position: absolute` so
  it is captured with the sheet.
- The menu is named `menu` only during altitude moves so it holds still above
  the sheet instead of being covered by it mid-flight.
- Arrival keyframes use `backwards` fill, never `both`: a held transform
  would make the element a containing block for its fixed descendants (the
  close button on `/about/` once ended up at the bottom of the page).

The "one named element" rule still holds for the canvas: `sky` and `menu`
are never on it.

## Astro router event order (what you can rely on)

```
astro:before-preparation   old page still live — claim names, save state,
                           wrap e.loader to preload/decode
astro:after-preparation
  ── old snapshot captured (startViewTransition) ──
astro:before-swap
astro:after-swap           new DOM in place, still inside the update callback —
                           anything that affects the NEW snapshot happens here,
                           synchronously
  ── new snapshot captured, animations start ──
astro:page-load            after the update callback; animations are running
```

## Traps (each of these has bitten already or will)

- **Scripts must already be loaded.** A module that only loads with the
  detail page cannot see the navigation that brought it in, and a canvas
  script that loads after the swap mounts *after* the snapshot. That's why
  every lifecycle module is imported from `src/scripts/app.ts`, loaded once on
  every page. Never add a page-local `<script>` that needs router events.
- **One named element.** Naming all islands makes the browser snapshot each
  one separately on every navigation, and unmatched names animate as stray
  exits. Claim on demand; `claim()` always releases the previous name first.
- **Don't move the hero's ancestors during the reveal.** The morph's end rect
  is captured once. If a parent translates in, the image jumps when the
  pseudo-elements are removed. The gallery panel is a separate `.reveal-fade`
  layer for that reason; the hero itself has no reveal animation.
- **Keep aspect ratios equal.** The island and detail hero must render the
  same image at the same aspect ratio, or the cross-fade shows distortion.
- **Off-screen endpoints.** If the island (forward) or hero (back, e.g.
  scrolled away inside the detail page's image panel — visibility is checked
  against the nearest `[data-scroll]` box, not just the window) isn't
  visible, don't name it — a plain cross-fade beats an
  image flying in from nowhere.
- **`<html>` attributes are replaced on swap.** Theme is re-applied in
  `astro:after-swap` by the inline bootstrap in `Base.astro`. Anything else
  stored on `<html>` must be too.
- **Reduced motion** disables all VT animations (Astro's own CSS) — the swap
  is instant. Don't fight that.

## Detail page layout

On desktop (>860px) the detail page is exactly one viewport tall: header +
info column + image panel. Only the panel (`[data-scroll]`) scrolls; wheel
events anywhere else on the page are forwarded to it, and it takes focus on
mount so keyboard scrolling works. On very short screens the info column
scrolls itself to its end before handing the wheel back to the panel. Phones
use normal document scroll.

Dev note: running `pnpm build` while `pnpm dev` is up triggers a full reload
in open tabs, and view transitions never start in a hidden/background tab.
Don't mistake either for a transition bug.
