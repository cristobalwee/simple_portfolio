# Motion

## Tokens (`src/styles/tokens.css`)

| Token | Value | Use |
| --- | --- | --- |
| `--ease-out` | expo out | Small responses: hover, menu, toggles |
| `--ease-in-out` | sine-ish | Fades that leave and return |
| `--ease-altitude` | in-out, long settle | Route-level motion (levels, reveals) |
| `--ease-reveal` | soft start, long glide | Masked text rising/sinking |
| `--ease-focus` | steep in-out | The writing sheet: builds, then snaps into focus |
| `--ease-arrive` | moving from frame one, long settle | A level arriving right behind an exit |
| `--ease-morph` | soft in-out | The shared-element morph |
| `--ease-spring` | `linear()` overshoot | Tiny feedback only: hover/press on tags, toggles, thumbs. Never entrances |
| `--dur-fast` 160ms | | Color/hover feedback |
| `--dur` 320ms | | Small state changes |
| `--dur-slow` 760ms | | Non-text reveals, entrances |
| `--dur-text` / `--dur-text-out` | 1400 / 720ms | Masked text in / out |
| `--dur-focus` / `-out` | 680 / 460ms | Writing sheet in / out of focus |
| `--dur-morph` 880ms | | Route morph |
| `--stagger` 70ms | | Gap between staggered siblings |
| `--dur-altitude` / `-out` | 1300 / 900ms | Arriving at / leaving a level |
| `--aloft-scale`, `--sky-blur` | 0.94, 10px | The world seen from the sky |
| `--focus-blur`, `--focus-scale` | 14px, 1.06 | How far out of focus (and toward the camera) the sheet starts |

Use tokens; if a new value is genuinely needed, add a token.

## Principles

- **Text rises through a mask.** The origin (hero) is the one exception: it
  comes into focus instead (see below). All other text enters by sliding up into a fixed
  clip window from just below it — transform only, never a fade — and exits
  by sinking back down. Markup: `<p class="mask"><span class="mask__in">…`
  (`base.css`); markdown prose gets it from the `rehypeMaskedText` plugin.
  `--i` orders the stagger. The writing sheet is the one place text stays
  still (it arrives as a whole, in focus). Things that aren't text (images, panels, chips'
  surfaces) use `.reveal` / `.reveal-fade`.
- **Gradual at the route level.** Navigations ease in *and* out and take
  around a second; quick expo-outs are for direct responses (hover, press,
  menu). Writing is the deliberate exception: a quick focus-pull.

- **Compositor only.** `transform`, `opacity`, `filter` sparingly (the intro
  blur runs once), `clip-path` only on small surfaces (the menu). Prefer the
  individual `translate`/`scale`/`rotate` properties when they compose with an
  existing `transform`.
- **Exit faster than enter.** Things leave in ~60% of the time they take to
  arrive, with less travel.
- **Small distances.** Entrances travel 8–24px. Nothing slides across the
  screen except the morphing image and the camera itself.
- **Choreograph by meaning.** Landing on the world — first load and coming
  back up from about are the *same* routine (`land()` in
  `canvas/index.ts`, keyed on `data-enter`) — the islands on screen condense
  first in a shuffled stagger, each pointer pops as its own island lands,
  the origin comes into focus meanwhile — a fade and blur resolving, section
  by section (hint, name, role, buttons) — and the HUD comes last: menu and
  coordinates fade, the minimap rises quickly. On a detail page: meta → title → summary → tags → images.
- **Continuity over keyframes.** Interactive motion (camera, drag, fling) is
  simulated, not keyframed, so it can be interrupted at any moment without a
  jump. Grabbing a gliding canvas stops it instantly.
- **Alive, not busy.** Life comes from response — the canvas gliding,
  hover feedback, the morph — not from ambient
  loops. No idle bobbing/floating, and nothing that lags behind the camera:
  anything attached to the scene moves exactly with it. The scene itself
  responds to the hand: it leans a few px against the cursor and pulls back
  slightly while dragged (see canvas.md).
- **The first-load landing plays once per visit.** The canvas ships with
  `data-enter` (its landing state, from the first paint); `html.intro` (set
  by the inline bootstrap on the first document load only) makes `land()`
  add the shuffled island order. The canvas drops `data-enter` once it has
  played, so persisting it into writing and back never replays it.

## Reduced motion

`prefers-reduced-motion: reduce` collapses CSS animations/transitions to 1ms
(`base.css`), disables view-transition animations, makes the engine's ease
near-instant (no fling). Test it.
