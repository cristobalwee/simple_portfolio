/**
 * Canvas lifecycle. Mounted on first load and re-mounted inside
 * `astro:after-swap` (synchronously, before the incoming view-transition
 * snapshot) so a returning visitor lands exactly where they left, and the
 * morph has a correct destination.
 */
import { CanvasEngine, type Vec } from "./engine";
import { morph } from "../morph";
import { holdFor } from "../altitude";
import { depthOf, slugFromPath } from "~/lib/world";

type Instance = { root: HTMLElement; engine: CanvasEngine; destroy: () => void };

let current: Instance | null = null;
/** Camera to restore when the canvas comes back within this visit. */
let saved: Vec | null = null;

/** Behind the writing sheet the world is visible but out of reach. */
const settle = (root: HTMLElement) => {
  root.inert = document.documentElement.classList.contains("is-aloft");
};

function mount(): Instance | null {
  const root = document.querySelector<HTMLElement>("[data-canvas]");
  if (!root) return null;
  settle(root);
  // The canvas persists across world ↔ writing navigations.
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

  current = {
    root,
    engine,
    destroy: () => {
      ac.abort();
      ro.disconnect();
      engine.destroy();
    },
  };
  // First load lands exactly like coming back up from about.
  const html = document.documentElement;
  if (html.classList.contains("intro")) {
    land(current);
    setTimeout(() => html.classList.remove("intro"), 3200);
  }
  return current;
}

/**
 * Give the islands on screen a shuffled, slightly irregular stagger for an
 * altitude move (read by Island/Tag CSS as `prop`). Off-screen islands keep
 * no delay: nobody sees them go.
 */
function stagger(inst: Instance, prop: string, start: number) {
  const islands = [...inst.root.querySelectorAll<HTMLElement>("[data-island]")].filter((el) =>
    inst.engine.isVisible(el),
  );
  for (let i = islands.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [islands[i], islands[j]] = [islands[j], islands[i]];
  }
  islands.forEach((el, k) => {
    const delay = `${Math.round(start + k * 75 + Math.random() * 55)}ms`;
    el.style.setProperty(prop, delay);
    inst.root.querySelector<HTMLElement>(`[data-tag="${el.dataset.island}"]`)?.style.setProperty(prop, delay);
  });
}

/**
 * Landing on the world (first load, or back up from about): islands condense
 * in a shuffled stagger, each pointer pops as its island lands, the origin
 * comes into focus meanwhile, the HUD comes last (Island/Tag/Hero/Canvas
 * CSS, all keyed on `data-enter`). The server renders the canvas with
 * `data-enter` already set, so a first load is in its landing state from the
 * first paint; this adds the shuffled island order. The attribute is dropped
 * once it has played: the canvas persists into writing, and re-inserting it
 * would replay it.
 */
let landed = 0;
function land(inst: Instance) {
  stagger(inst, "--enter-delay", 80);
  inst.root.dataset.enter = "";
  clearTimeout(landed);
  landed = window.setTimeout(() => delete inst.root.dataset.enter, 3200);
}

function unmountIfDetached() {
  if (current && !current.root.isConnected) {
    current.destroy();
    current = null;
  }
}

/* ---------- navigation wiring ---------- */

document.addEventListener("astro:before-preparation", (e) => {
  if (!current) return;
  // Wherever we go, the camera is where we'll be when the world returns.
  saved = { ...current.engine.target };
  delete current.root.dataset.enter;
  // Descending to the level below: the origin sinks into the page, then the
  // islands lift past the camera one by one; only then does the page swap.
  if (e.from.pathname === "/" && depthOf(e.to.pathname) > 0) {
    stagger(current, "--exit-delay", 200);
    current.root.dataset.exit = "descend";
    // Islands are invisible for the second half of their lift (Island CSS).
    holdFor(e, current.root, 500);
  }
  const toSlug = slugFromPath(e.to.pathname);
  if (toSlug) {
    const island = current.root.querySelector<HTMLElement>(`[data-island="${toSlug}"] [data-morph]`);
    morph.claim(island && current.engine.isVisible(island) ? island : null, toSlug);
    morph.preloadFor(e);
  }
});

document.addEventListener("astro:after-swap", () => {
  unmountIfDetached();
  const inst = mount();
  const html = document.documentElement;
  // Back up from the level below: a landing. Any other arrival (back from a
  // project) must not play the landing the server rendered in; dropping it
  // here, before the new snapshot, means it never shows.
  if (inst && html.dataset.altitude === "up" && html.dataset.altFrom === "deep") land(inst);
  else if (inst) delete inst.root.dataset.enter;
  const fromSlug = morph.leaving;
  if (inst && fromSlug) {
    const island = inst.root.querySelector<HTMLElement>(`[data-island="${fromSlug}"] [data-morph]`);
    morph.claim(island && inst.engine.isVisible(island) ? island : null, fromSlug);
  }
});

mount();
