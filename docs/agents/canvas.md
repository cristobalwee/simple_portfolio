# The canvas

## Coordinate system

- The **world** is a zero-size element (`[data-world]`) at the viewport's
  top-left. Everything in it is absolutely positioned in **world px relative
  to the origin (0,0)**; negative coordinates are normal.
- The **camera** is the world point shown at the viewport center. The world's
  transform is `translate3d(view/2 − camera)`. Camera `(0,0)` = origin
  centered, which is the state on every fresh load.
- **World size** (`WORLD` in `src/lib/world.ts`) bounds the camera:
  it can travel until a world edge meets a viewport edge. If the viewport is
  larger than the world on an axis, that axis doesn't pan.
- The HUD readout shows the camera in Cartesian terms (y up). Clicking it
  recenters.

## One scene, every device

The world is **the same scene on every device**: same islands, same relative
positions. Two scene scales on `.canvas` size it to the viewport:

| Viewport | `--s` (spacing) | `--si` (island size) |
| --- | --- | --- |
| ≤640px | 0.66 | 0.66 |
| default | 1 | 1 |
| ≥1900px | 1.15 | 1.22 |
| ≥2500px | 1.3 | 1.42 |

`--s` multiplies island centers and the world bounds; `--si` multiplies island
dimensions about their centers. On phones they're equal (the scene simply
shrinks); on big screens islands grow faster than the gaps between them so the
scene gets slightly denser, not just bigger — keep the difference modest
(≈0.1); larger gaps between `--si` and `--s` read as cramped. The hero, pointers, and HUD never scale.
When placing islands, check for overlaps at the largest `--si` (gaps shrink by
`(si − s) × size`) — keep ≥60px between islands there.

- Islands compute `left/top/width` from those two scales (see
  `Island.astro`); `Tag.astro` anchors pointers with the same math.
- The engine reads `--s`, works in scaled px (camera, bounds), and converts
  the camera if a resize crosses the breakpoint. `engine.scale` exposes it.
- The coords readout divides by the scale, so it shows world units everywhere.
- The minimap works in normalized world space and needs no scale.

Each project's placement lives in its markdown frontmatter:

```yaml
island: { x: -398, y: 377, w: 430, side: n }
```

- `x`/`y`: island top-left; `w`: width, in world units (height follows the
  cover's aspect ratio).
- `side` (optional): where the pointer rests while in view —
  `n|ne|e|se|s|sw|w|nw`. Defaults to the side facing the origin.

Composition rules: keep a calm ring around the centerfold (≈ ±240px × ±200px)
free of islands and pointers; let several islands sit partly off-screen at
load so the pointers invite exploration.

## Island count

The canvas holds **8 islands**. More reads as clutter; to feature a new
project, replace one.

## Pointers (tags)

Each island has one pointer: a colored pill with an arrow, placed **in the
world** at a fixed spot on the island's `side` — anchored to that edge's
midpoint (or the corner, for diagonals) with the arrow tip a constant 12px
gap from the island. It's pure CSS (`Tag.astro`, same scene math as
`Island.astro`), so it scrolls exactly with the scene, passes under the HUD
and minimap like everything else, and costs nothing per frame. The pill never
scales with the scene; only its anchor follows the island. On phones it
keeps its label, slightly smaller.

Clicking a pointer flies the camera to center its island (it doesn't open the
detail view; the island does that). Hovering an island nudges its pointer.

## The engine (`src/scripts/canvas/engine.ts`)

One rAF loop, started on demand and stopped when settled:

```
pos += (target − pos) · (1 − e^(−k·dt))
```

- **Frame-rate independent** exponential ease. `k` varies by input: wheel/keys
  ≈ 10–13 (snappy), drag release ≈ 3.6 (long glide), focus ≈ 7.
- **Wheel/trackpad** moves `target` (no inertia of our own on top of the
  OS's; the ease just smooths discrete wheels). `ctrl+wheel` is left to the
  browser (zoom).
- **Drag** drives `pos` directly (zero lag under the finger) after a 6px
  threshold, with an iOS-style rubber band past the bounds. On release the
  target is projected to `pos + v/k`, which makes the ease start at exactly
  the release velocity — no seam between finger and glide. A pause before
  lifting means no fling.
- A drag swallows the following click (capture listener on `window`, which
  runs before the router), so dragging across an island never opens it.
- **Keyboard**: arrows (shift = bigger steps), Home/0 recenters. *Keyboard*
  focus (`:focus-visible`) on an island that's off-screen pans to it; the
  viewport uses `overflow: clip` so the browser can't scroll it behind our
  back. A click focuses the island too, but must never move the scene: the
  island morphs from exactly where it sits, even half off-screen.
- **Settling** snaps to the device-pixel grid so text and images rest crisp.
- **Lean** (mouse only): the scene shifts up to `LEAN` px *against* the
  cursor, eased, so moving toward an edge peeks a little further that way.
  Frozen mid-drag, off when the canvas is inert or motion is reduced. The
  last cursor position is shared across engine instances so a remounted
  canvas (back from a project) starts where the morph expects it.
- **Drag zoom** (mouse and touch): the scene eases back to `ZOOM_DRAG` while
  a drag is active and returns on release, about the viewport center. Drag
  deltas are applied step by step divided by the current zoom, so the scene
  stays under the finger while the zoom eases.
- Lean and zoom ride the same loop and the same transform as the camera, and
  the loop still stops when all three have settled. Neither changes `pos`:
  coordinates, the minimap and the saved camera ignore them.

## Fixed marks

The coordinates and the center crosshair are drawn in `--ink-invert` (white)
with `mix-blend-mode: difference`, so they invert whatever passes beneath
them and stay readable over any island, in both themes. That only works
because `.canvas` paints the page background itself: the blend sees just
what's inside that box. The crosshair marks where the camera is looking and
is always visible on the world (hidden only behind the writing sheet).

Per frame the engine writes: world transform, minimap
viewport transform, and the coords text (only when it changes). Do not add
layout reads, `getComputedStyle`, or DOM queries to the loop; measure in
`measure()` (mount/resize) instead.

## Lifecycle (`src/scripts/canvas/index.ts`)

- Mounted at startup and **synchronously inside `astro:after-swap`**, so on a
  return trip the camera is already restored before the view transition
  captures the new page (otherwise the morph would target the wrong spot).
- The camera **target** is saved whenever the canvas page is left and
  restored on return within the same visit. A fresh load always starts at the
  origin.
- The canvas root carries `transition:persist="world"`. The writing routes
  render it too (`World.astro`), as scenery behind the sheet: between "/" and
  `/writing/*` it is the *same element*, so camera and engine survive
  untouched. On `html.is-aloft` it is scaled down (`--aloft-scale`), blurred
  by `.canvas__haze` (a `backdrop-filter` layer, `--sky-blur`), its HUD is
  hidden, and the root is `inert` (the engine ignores keys while inert).
- Leaving `/` for about, `stagger()` gives the on-screen islands shuffled
  `--exit-delay`s and the root gets `data-exit="descend"`; returning from
  about — and on first load — `land()` sets `--enter-delay`s and
  `data-enter` (dropped once played). The canvas is *server-rendered* with
  `data-enter`, so a first load is in its landing state from the first
  paint, before any script; `after-swap` drops it on arrivals that aren't
  landings (back from a project). Never make the landing's start state
  depend on JS running: whatever paints first is what visitors see. See
  [transitions](transitions.md#altitude-writing--world--about).

## Minimap

Pure CSS placement from the same `--x/--y/--w` vars (percentages of the world
size), so it's always in sync with the layout. JS only sizes the viewport
rectangle (on resize) and moves it (transform, per frame). Press/drag on it to
fly the camera.

## Adding a project

1. Add `src/content/work/<slug>.md` (copy an existing one). The `cover` is the
   island image **and** the detail hero — same URL, so it's cached and the
   morph is instant.
2. Pick an `accent` token, place the island, and (optionally) pick the
   pointer's `side`.
3. Check desktop and phone viewports, the minimap, and the transition in and
   out.

Images live in `public/` and are served as-is (not run through
`astro:assets`) so the canvas and detail page share one URL. Provide covers at
~2× their largest displayed width (≈1100–1700px wide), as WebP.
