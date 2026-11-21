# AGENTS.md

Guidance for any agent (or human) changing this codebase. Read this first, then
the topic guides in [`docs/agents/`](docs/agents).

## What this site is

A personal portfolio built as an **omnidirectional canvas**. On load, an origin
point (the name/title "centerfold") is anchored at the exact center of the
viewport on every device. Visitors scroll, drag, use the keyboard, or use the
minimap to travel around a world of project **islands** (images). Colored
**pointers** (tags) sit at a fixed spot beside each island in the scene and
scroll with it. Clicking a pointer flies the camera to its island. Clicking an island **morphs** its image into place
on that project's detail route while everything else fades out, and the detail
content staggers in behind it. Closing reverses the morph back onto the exact
camera position the visitor left.

The bar is a site that feels **vibrant, alive, elegant, and effortlessly
smooth** — never a max-width column of text and accordions.

## Priorities (in order — when they conflict, the higher one wins)

1. **Performance.** 60fps+ on a mid-range phone while panning and during
   every transition. Minimal JS (vanilla TS, no UI framework). Nothing runs
   while the page is still.
2. **Smoothness.** Motion is continuous: no jumps, no snaps, no velocity
   discontinuities. Inputs hand off to animations at the same velocity.
3. **Elegance.** Restraint over spectacle. Calm easing, small distances,
   short durations, typographic quiet. Every motion has a reason.
4. **Responsiveness.** Phone, tablet, laptop, ultrawide; touch, trackpad,
   mouse wheel, keyboard. The origin is centered on every one of them.
5. **Seamlessness.** Route changes never feel like page loads. The image you
   clicked is the image you land on. State (camera, theme) survives navigation.
6. **Themeability.** Dark and light are first-class. All color, motion, and
   spacing come from tokens; a theme is a token swap, never a component edit.

## Non-negotiables

- **Animate only `transform` and `opacity`** (plus `clip-path` on small
  elements, and View Transition pseudo-elements). Never animate layout
  properties (`top`, `left`, `width`, `height`, `margin`…) on anything that
  moves every frame.
- **No layout reads inside a frame loop.** Measure on mount/resize, cache, then
  write. The camera loop only writes `transform`s and one `textContent`.
- **Idle means idle.** rAF loops stop when settled. No polling, no timers
  ticking in the background, no scroll listeners doing work.
- **One shared element per navigation.** Only the clicked island and its
  detail hero carry a `view-transition-name`. Never name elements statically
  on the canvas. See [transitions](docs/agents/transitions.md).
- **No hard-coded colors.** Use tokens from `src/styles/tokens.css`, defined
  for both themes. See [theming](docs/agents/theming.md).
- **One scene for every device.** Same world, same relative positions; the
  scene scales shrink it on phones and densify it on very large screens
  (islands grow faster than their spacing), while UI (hero, pointers, HUD)
  keeps its size. No per-breakpoint layouts.
- **No ambient loops or lag.** Nothing bobs idly; nothing trails the camera.
- **Respect `prefers-reduced-motion`.** Movement becomes near-instant; nothing
  flings or glides. Function is never lost.
- **Keep the JS budget tiny.** Today: ~10 KB gzipped for everything, including
  Astro's router. Adding a dependency needs a very good reason; animation
  libraries are not one (CSS + View Transitions + the engine cover it).
- **Accessibility is part of polish.** Islands are real links, focus pans the
  camera to them, arrow keys/Home move the canvas, Escape closes things,
  menus manage focus and `inert`.

## Architecture map

```
src/
  content.config.ts        Content schema (work + writing collections)
  content/work/*.md        One file per project: copy, images, island layout
  lib/world.ts             World sizes, breakpoint query, morph naming, URLs
  lib/site.ts              Nav + social links
  layouts/Base.astro       <head>, theme bootstrap, ClientRouter, app entry
  pages/index.astro        The canvas
  pages/work/[slug].astro  Detail route (hero = morph target)
  components/              Canvas, Island, Tag, Hero, Minimap, Menu, CloseButton
  scripts/app.ts           Single client entry (imports every lifecycle module)
  scripts/nav.ts           Remembers where the current page came from
  scripts/morph.ts         Claims/releases the one shared-element name
  scripts/canvas/engine.ts Camera: input → target → eased position → transform
  scripts/canvas/index.ts  Canvas mount/unmount, minimap, coords, restore
  scripts/dev/agentation.ts Agentation annotation toolbar (dev only)
  scripts/detail.ts        Close/Escape → back to canvas
  scripts/menu.ts          Menu open/close + theme switch
  styles/tokens.css        All design tokens, both themes
  styles/base.css          Reset, primitives (.chip-button, .reveal…)
  styles/transitions.css   Route transition choreography
```

Topic guides:

- [docs/agents/canvas.md](docs/agents/canvas.md) — world coordinates, the
  camera engine, inputs, layouts per breakpoint, the minimap, adding a project.
- [docs/agents/transitions.md](docs/agents/transitions.md) — the morph, Astro
  router event ordering, and the traps that break seamlessness.
- [docs/agents/motion.md](docs/agents/motion.md) — easing/duration tokens,
  choreography rules, reduced motion.
- [docs/agents/theming.md](docs/agents/theming.md) — tokens, theme bootstrap,
  adding colors.

## Working here

```bash
pnpm install
pnpm dev        # http://localhost:4321
pnpm build      # must pass before you hand work back
```

In dev, the [Agentation](https://www.agentation.com/) toolbar (bottom-right)
lets the user annotate the UI; it syncs to the `agentation` MCP server on
`localhost:4747` when that's running. Check pending annotations with the
agentation MCP tools when asked to address feedback. It's lazy-loaded behind
`import.meta.env.DEV`, so React never ships to production.

Before calling a change done, verify it **in a real browser**:

1. Load `/` at ~1440×1024, ~402×874 and ~2560×1440: origin centered, same
   scene at every size (smaller on the phone, larger on the big screen), pointers sit the same gap from their
   islands and scroll with the scene.
2. Pan with wheel/trackpad, drag (including a fast fling and a drag past the
   edge), arrow keys, Home, and the minimap. Motion is continuous; it settles
   and the loop stops.
3. Click an island → the image morphs into the detail hero; the rest fades;
   detail content staggers in. Close (button, Escape, browser back) → morphs
   back to the same camera position.
4. Toggle light/dark in the menu on both routes.
5. Check DevTools Performance while panning: no layout/style recalcs per
   frame beyond the transform writes, no long tasks.
6. Emulate `prefers-reduced-motion: reduce` once.

Things that are intentionally **not built yet**: the `/about` and `/writing`
routes (the centerfold links point at them). Writing content already lives in
`src/content/writing/`.
