# Motion

## Tokens (`src/styles/tokens.css`)

| Token | Value | Use |
| --- | --- | --- |
| `--ease-out` | expo out | Default for everything entering or responding |
| `--ease-in-out` | sine-ish | Things that leave and return (menu closing) |
| `--ease-morph` | soft out | The shared-element morph |
| `--ease-spring` | `linear()` overshoot | Small pops only: tags, toggles, thumbs |
| `--dur-fast` 160ms | | Color/hover feedback |
| `--dur` 320ms | | Small state changes |
| `--dur-slow` 640ms | | Reveals, entrances |
| `--dur-morph` 720ms | | Route morph |
| `--stagger` 55ms | | Gap between staggered siblings |

Use tokens; if a new value is genuinely needed, add a token.

## Principles

- **Compositor only.** `transform`, `opacity`, `filter` sparingly (the intro
  blur runs once), `clip-path` only on small surfaces (the menu). Prefer the
  individual `translate`/`scale`/`rotate` properties when they compose with an
  existing `transform`.
- **Exit faster than enter.** Things leave in ~60% of the time they take to
  arrive, with less travel.
- **Small distances.** Entrances travel 8–24px. Nothing slides across the
  screen except the morphing image and the camera itself.
- **Choreograph by meaning.** On first load the origin arrives first, then
  islands bloom outward by distance from the origin, then tags pop, then the
  HUD settles. On a detail page: meta → title → summary → tags → images.
- **Continuity over keyframes.** Interactive motion (camera, drag, fling) is
  simulated, not keyframed, so it can be interrupted at any moment without a
  jump. Grabbing a gliding canvas stops it instantly.
- **Alive, not busy.** Life comes from response — the canvas gliding,
  hover feedback, the morph — not from ambient
  loops. No idle bobbing/floating, and nothing that lags behind the camera:
  anything attached to the scene moves exactly with it.
- **Intro plays once per visit.** It's gated by `html.intro`, set by the
  inline bootstrap on the first document load only.

## Reduced motion

`prefers-reduced-motion: reduce` collapses CSS animations/transitions to 1ms
(`base.css`), disables view-transition animations, makes the engine's ease
near-instant (no fling). Test it.
