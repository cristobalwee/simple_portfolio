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
