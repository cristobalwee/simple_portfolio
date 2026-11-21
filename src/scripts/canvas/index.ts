/**
 * Canvas lifecycle. Mounted on first load and re-mounted inside
 * `astro:after-swap` (synchronously, before the incoming view-transition
 * snapshot) so a returning visitor lands exactly where they left, and the
 * morph has a correct destination.
 */
import { CanvasEngine, type Vec } from "./engine";
import { morph } from "../morph";
import { slugFromPath } from "~/lib/world";

type Instance = { root: HTMLElement; engine: CanvasEngine; destroy: () => void };

let current: Instance | null = null;
/** Camera to restore when the canvas comes back within this visit. */
let saved: Vec | null = null;

function mount(): Instance | null {
  const root = document.querySelector<HTMLElement>("[data-canvas]");
  if (!root) return null;
  if (current?.root === root) return current;
  current?.destroy();

  const viewport = root.querySelector<HTMLElement>("[data-viewport]")!;
  const world = root.querySelector<HTMLElement>("[data-world]")!;
  const coords = root.querySelector<HTMLElement>("[data-coords]");
  const map = root.querySelector<HTMLElement>("[data-minimap-map]");
  const view = root.querySelector<HTMLElement>("[data-minimap-view]");
  const ac = new AbortController();
  const { signal } = ac;

  // Minimap scale (map px per world px), refreshed on resize.
  let mm = { w: 0, h: 0, sx: 0, sy: 0 };
  let lastCoords = "";

  const measureMap = () => {
    if (!map || !view) return;
    const ws = engine.worldSize;
    mm.w = map.clientWidth;
    mm.h = map.clientHeight;
    mm.sx = mm.w / ws.x;
    mm.sy = mm.h / ws.y;
    view.style.width = `${engine.viewSize.x * mm.sx}px`;
    view.style.height = `${engine.viewSize.y * mm.sy}px`;
  };

  const onFrame = (pos: Readonly<Vec>, vs: Readonly<Vec>, scale: number) => {
    if (view && mm.w) {
      const ws = engine.worldSize;
      const x = (pos.x - vs.x / 2 + ws.x / 2) * mm.sx;
      const y = (pos.y - vs.y / 2 + ws.y / 2) * mm.sy;
      view.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
    if (coords) {
      // Cartesian readout in world units (same on every device); y grows up.
      const x = pos.x / scale;
      const y = pos.y === 0 ? 0 : -pos.y / scale;
      const text = `x: ${x.toFixed(1)}  y: ${y.toFixed(1)}`;
      if (text !== lastCoords) coords.textContent = lastCoords = text;
    }
  };

  const engine = new CanvasEngine({
    root,
    viewport,
    world,
    initial: saved ?? { x: 0, y: 0 },
    onFrame: (p, v, s) => onFrame(p, v, s),
  });
  saved = null;
  const remeasure = () => {
    measureMap();
    onFrame(engine.pos, engine.viewSize, engine.scale);
  };
  remeasure();
  const ro = new ResizeObserver(remeasure);
  ro.observe(root);
  if (map) ro.observe(map);

  // Minimap: press or drag to fly the camera there.
  if (map) {
    let dragging = false;
    const toWorld = (e: PointerEvent): Vec => {
      const r = map.getBoundingClientRect();
      const ws = engine.worldSize;
      return {
        x: ((e.clientX - r.left) / r.width - 0.5) * ws.x,
        y: ((e.clientY - r.top) / r.height - 0.5) * ws.y,
      };
    };
    map.addEventListener(
      "pointerdown",
      (e) => {
        dragging = true;
        map.setPointerCapture(e.pointerId);
        engine.panTo(toWorld(e), 9);
      },
      { signal },
    );
    map.addEventListener(
      "pointermove",
      (e) => dragging && engine.panTo(toWorld(e), 16),
      { passive: true, signal },
    );
    const end = () => (dragging = false);
    map.addEventListener("pointerup", end, { signal });
    map.addEventListener("pointercancel", end, { signal });
  }

  // Pointers fly the camera to their island.
  world.addEventListener(
    "click",
    (e) => {
      const tag = (e.target as Element).closest<HTMLElement>("[data-tag]");
      if (!tag) return;
      const [x, y, w, h] = (tag.dataset.rect ?? "0,0,0,0").split(",").map(Number);
      const s = engine.scale;
      engine.panTo({ x: (x + w / 2) * s, y: (y + h / 2) * s }, 4.5);
    },
    { signal },
  );

  root
    .querySelector("[data-recenter]")
    ?.addEventListener("click", () => engine.panTo({ x: 0, y: 0 }, 6), { signal });

  // Island ↔ tag hover coupling (they live on separate layers).
  const tagFor = (el: Element | null) => {
    const slug = el?.closest<HTMLElement>("[data-island]")?.dataset.island;
    return slug ? root.querySelector<HTMLElement>(`[data-tag="${slug}"]`) : null;
  };
  viewport.addEventListener(
    "pointerover",
    (e) => tagFor(e.target as Element)?.classList.add("is-hot"),
    { signal },
  );
  viewport.addEventListener(
    "pointerout",
    (e) => tagFor(e.target as Element)?.classList.remove("is-hot"),
    { signal },
  );

  // Intro choreography runs once; drop the class so later renders are calm.
  const html = document.documentElement;
  if (html.classList.contains("intro")) {
    setTimeout(() => html.classList.remove("intro"), 2400);
  }

  current = {
    root,
    engine,
    destroy: () => {
      ac.abort();
      ro.disconnect();
      engine.destroy();
    },
  };
  return current;
}

function unmountIfDetached() {
  if (current && !current.root.isConnected) {
    current.destroy();
    current = null;
  }
}

/* ---------- navigation wiring ---------- */

document.addEventListener("astro:before-preparation", (e) => {
  const toSlug = slugFromPath(e.to.pathname);
  if (current && toSlug) {
    saved = { ...current.engine.target };
    const island = current.root.querySelector<HTMLElement>(`[data-island="${toSlug}"] [data-morph]`);
    morph.claim(island && current.engine.isVisible(island) ? island : null, toSlug);
    morph.preloadFor(e);
  }
});

document.addEventListener("astro:after-swap", () => {
  unmountIfDetached();
  const inst = mount();
  const fromSlug = morph.leaving;
  if (inst && fromSlug) {
    const island = inst.root.querySelector<HTMLElement>(`[data-island="${fromSlug}"] [data-morph]`);
    morph.claim(island && inst.engine.isVisible(island) ? island : null, fromSlug);
  }
});

mount();
