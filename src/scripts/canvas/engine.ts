/**
 * Camera engine for the omnidirectional canvas.
 *
 * The camera is the world point shown at the viewport center; (0,0) is the
 * origin. One rAF loop eases `pos` toward `target` with a frame-rate
 * independent exponential, and goes idle as soon as it settles — nothing runs
 * while the page is still.
 *
 * Inputs all reduce to "move target" (wheel, keys, minimap, focus) or
 * "drive pos directly" (drag). A release fling hands off continuously: the
 * target is projected as `pos + v / k`, so the ease starts at exactly the
 * finger's velocity.
 *
 * Two small eased values ride the same loop and the same transform:
 *   lean  the scene shifts a few px against the mouse, so moving the cursor
 *         toward an edge peeks a little further that way (mouse only)
 *   zoom  the scene pulls back slightly while it is being dragged, so more
 *         of it is in view on the move (mouse and touch)
 * Neither changes the camera (`pos`): coordinates, the minimap and the
 * saved position ignore them.
 *
 * Per-frame work is limited to transform writes and a short textContent.
 * No layout reads happen inside the loop.
 */

export type Vec = { x: number; y: number };

export interface EngineOptions {
  /** Element receiving input (the canvas root). */
  root: HTMLElement;
  /** Element whose overflow clips the world; drag starts here. */
  viewport: HTMLElement;
  /** Element translated by the camera. */
  world: HTMLElement;
  initial?: Vec;
  /** `scale` is the scene scale (world units → px). */
  onFrame?: (pos: Readonly<Vec>, view: Readonly<Vec>, scale: number) => void;
}

const DRAG_THRESHOLD = 6; // px before a press becomes a drag
const K_WHEEL = 13; // ease rate (1/s) for wheel, keys, minimap
const K_FLING = 3.6; // softer rate after a drag release → longer glide
const K_FOCUS = 7;
const MAX_FLING = 4.5; // px/ms cap on release velocity
const SETTLE = 0.05; // px
const LEAN = 32; // px of shift with the cursor at a viewport edge
const K_LEAN = 4.5; // ease rate (1/s): unhurried, never twitchy
const ZOOM_DRAG = 0.93; // scene scale while dragging
const K_ZOOM = 7;
const ZOOM_SETTLE = 0.0004;

/** Last mouse position, as −1…1 from the viewport center. Shared across
 *  engines so a remounted canvas starts leaning where the cursor already is
 *  (the morph back from a project lands on the right spot). */
const mouse = { x: 0, y: 0 };

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export class CanvasEngine {
  readonly pos: Vec;
  readonly target: Vec;
  private k = K_WHEEL;
  private view = { x: 0, y: 0 }; // viewport size
  private half = { x: 0, y: 0 }; // camera travel half-range
  private raf = 0;
  private last = 0;
  private dpr = 1;

  private lean = { x: 0, y: 0 };
  private zoom = 1;

  private drag: {
    id: number;
    last: Vec; // previous pointer position
    raw: Vec; // camera before the rubber band
    active: boolean;
    samples: { t: number; x: number; y: number }[];
  } | null = null;

  private ac = new AbortController();
  private ro: ResizeObserver;
  private reduce = reducedMotion();

  constructor(private o: EngineOptions) {
    this.pos = { ...(o.initial ?? { x: 0, y: 0 }) };
    this.target = { ...this.pos };
    this.measure();
    if (!this.reduce) this.lean = this.leanTarget();
    this.clampTo(this.pos);
    this.clampTo(this.target);
    // Synchronous first paint: callers rely on the camera being correct
    // before the view-transition snapshot is taken.
    this.render();
    this.bind();
    this.ro = new ResizeObserver(() => {
      this.measure();
      this.clampTo(this.target);
      this.render();
      this.wake();
    });
    this.ro.observe(o.viewport);
  }

  /* ---------------- public API ---------------- */

  get viewSize(): Readonly<Vec> {
    return this.view;
  }

  /** World size in px at the current scene scale. */
  get worldSize(): Readonly<Vec> {
    return { x: this.worldW, y: this.worldH };
  }

  /** Scene scale (world units → px); < 1 on phones. */
  get scale() {
    return this.s;
  }

  /** Ease the camera to a world point. */
  panTo(p: Vec, k = K_WHEEL) {
    this.target.x = p.x;
    this.target.y = p.y;
    this.clampTo(this.target);
    this.k = this.reduce ? 60 : k;
    this.wake();
  }

  panBy(dx: number, dy: number, k = K_WHEEL) {
    this.panTo({ x: this.target.x + dx, y: this.target.y + dy }, k);
  }

  /** Bring a world-space rect into view if it isn't already (focus, etc). */
  reveal(el: Element) {
    const r = el.getBoundingClientRect();
    const vr = this.o.viewport.getBoundingClientRect();
    const margin = 48;
    const fits =
      r.left >= vr.left + margin &&
      r.right <= vr.right - margin &&
      r.top >= vr.top + margin &&
      r.bottom <= vr.bottom - margin;
    if (fits) return;
    const cx = r.left + r.width / 2 - (vr.left + vr.width / 2);
    const cy = r.top + r.height / 2 - (vr.top + vr.height / 2);
    this.panTo({ x: this.pos.x + cx, y: this.pos.y + cy }, K_FOCUS);
  }

  /** True if any part of the element is inside the viewport. */
  isVisible(el: Element) {
    const r = el.getBoundingClientRect();
    return r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ac.abort();
    this.ro.disconnect();
  }

  /* ---------------- geometry ---------------- */

  private worldW = 0;
  private worldH = 0;
  private s = 1;

  private measure() {
    const cs = getComputedStyle(this.o.root);
    const s = parseFloat(cs.getPropertyValue("--s")) || 1;
    // Crossing a breakpoint rescales the scene: keep looking at the same spot.
    if (this.worldW && s !== this.s) {
      const k = s / this.s;
      this.pos.x *= k;
      this.pos.y *= k;
      this.target.x *= k;
      this.target.y *= k;
    }
    this.s = s;
    this.worldW = (parseFloat(cs.getPropertyValue("--ww")) || 0) * s;
    this.worldH = (parseFloat(cs.getPropertyValue("--wh")) || 0) * s;
    this.view.x = this.o.viewport.clientWidth;
    this.view.y = this.o.viewport.clientHeight;
    this.half.x = Math.max(0, (this.worldW - this.view.x) / 2);
    this.half.y = Math.max(0, (this.worldH - this.view.y) / 2);
    this.dpr = devicePixelRatio || 1;
    this.reduce = reducedMotion();
  }

  private clampTo(p: Vec) {
    p.x = Math.min(this.half.x, Math.max(-this.half.x, p.x));
    p.y = Math.min(this.half.y, Math.max(-this.half.y, p.y));
  }

  /** iOS-style rubber band past the edges while dragging. */
  private rubber(v: number, half: number, size: number) {
    const over = Math.abs(v) - half;
    if (over <= 0) return v;
    const d = size * 0.5;
    const eased = (1 - 1 / ((over * 0.55) / d + 1)) * d;
    return Math.sign(v) * (half + eased);
  }

  /* ---------------- loop ---------------- */

  private wake() {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    const dt = Math.min(64, now - this.last) / 1000;
    this.last = now;

    if (!this.drag?.active) {
      const a = 1 - Math.exp(-this.k * dt);
      this.pos.x += (this.target.x - this.pos.x) * a;
      this.pos.y += (this.target.y - this.pos.y) * a;
    }

    const lt = this.leanTarget();
    const al = 1 - Math.exp(-K_LEAN * dt);
    this.lean.x += (lt.x - this.lean.x) * al;
    this.lean.y += (lt.y - this.lean.y) * al;

    const zt = this.drag?.active && !this.reduce ? ZOOM_DRAG : 1;
    this.zoom += (zt - this.zoom) * (1 - Math.exp(-K_ZOOM * dt));

    const settled =
      !this.drag &&
      Math.abs(this.target.x - this.pos.x) < SETTLE &&
      Math.abs(this.target.y - this.pos.y) < SETTLE &&
      Math.abs(lt.x - this.lean.x) < SETTLE &&
      Math.abs(lt.y - this.lean.y) < SETTLE &&
      Math.abs(zt - this.zoom) < ZOOM_SETTLE;

    if (settled) {
      // Land on a device pixel so text and images rest crisp.
      const snap = (v: number) => Math.round(v * this.dpr) / this.dpr;
      this.pos.x = snap(this.target.x);
      this.pos.y = snap(this.target.y);
      this.lean.x = snap(lt.x);
      this.lean.y = snap(lt.y);
      this.zoom = zt;
      this.render();
      this.raf = 0;
      return;
    }

    this.render();
    this.raf = requestAnimationFrame(this.tick);
  };

  /** Where the lean wants to be: against the cursor, frozen mid-drag. */
  private leanTarget(): Vec {
    if (this.reduce || this.o.root.inert) return { x: 0, y: 0 };
    if (this.drag?.active) return this.lean;
    return { x: -mouse.x * LEAN, y: -mouse.y * LEAN };
  }

  private render() {
    const { pos, view, lean, zoom } = this;
    // Zoom is about the viewport center: the camera point stays put.
    const tx = view.x / 2 - pos.x * zoom + lean.x;
    const ty = view.y / 2 - pos.y * zoom + lean.y;
    this.o.world.style.transform =
      zoom === 1 ? `translate3d(${tx}px, ${ty}px, 0)` : `translate3d(${tx}px, ${ty}px, 0) scale(${zoom})`;
    this.o.onFrame?.(pos, view, this.s);
  }

  /* ---------------- input ---------------- */

  private bind() {
    const { root, viewport } = this.o;
    const signal = this.ac.signal;

    root.addEventListener("wheel", this.onWheel, { passive: false, signal });
    viewport.addEventListener("pointerdown", this.onDown, { signal });
    window.addEventListener("pointermove", this.onMove, { passive: true, signal });
    window.addEventListener("pointermove", this.onHover, { passive: true, signal });
    // Cursor left the window: ease back to center.
    document.documentElement.addEventListener(
      "pointerleave",
      (e) => {
        if (e.pointerType !== "mouse") return;
        mouse.x = mouse.y = 0;
        this.wake();
      },
      { signal },
    );
    window.addEventListener("pointerup", this.onUp, { signal });
    window.addEventListener("pointercancel", this.onCancel, { signal });
    window.addEventListener("keydown", this.onKey, { signal });
    // Focus can make the browser scroll an overflow:hidden box. Undo that
    // and pan the camera instead.
    viewport.addEventListener(
      "scroll",
      () => {
        viewport.scrollLeft = 0;
        viewport.scrollTop = 0;
      },
      { passive: true, signal },
    );
    viewport.addEventListener(
      "focusin",
      (e) => {
        const t = e.target as Element;
        // Keyboard focus only: a click focuses the island too, and it must
        // morph from exactly where it sits, never drag the scene along.
        // Pointers are mouse/touch affordances; they steer the camera
        // themselves on click.
        if (t === viewport || t.closest("[data-tag]") || !t.matches(":focus-visible")) return;
        this.reveal(t);
      },
      { signal },
    );
    // Native image/link drag would hijack the pointer stream.
    viewport.addEventListener("dragstart", (e) => e.preventDefault(), { signal });
  }

  private onWheel = (e: WheelEvent) => {
    if (e.ctrlKey) return; // pinch-zoom / browser zoom: leave it alone
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.view.y : 1;
    let dx = e.deltaX * unit;
    let dy = e.deltaY * unit;
    // Mouse wheels only scroll vertically; shift turns that sideways.
    if (e.shiftKey && dx === 0) [dx, dy] = [dy, 0];
    this.panBy(dx, dy, K_WHEEL);
  };

  private onDown = (e: PointerEvent) => {
    if (this.drag || !e.isPrimary) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // Stop any glide immediately: a press "catches" the canvas.
    this.target.x = this.pos.x;
    this.target.y = this.pos.y;
    this.drag = {
      id: e.pointerId,
      last: { x: e.clientX, y: e.clientY },
      raw: { ...this.pos },
      active: false,
      samples: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }],
    };
  };

  private onMove = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.last.x;
    const dy = e.clientY - d.last.y;

    if (!d.active) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      d.active = true;
      // Re-anchor so the canvas doesn't jump by the threshold distance.
      d.last = { x: e.clientX, y: e.clientY };
      try {
        this.o.viewport.setPointerCapture(e.pointerId);
      } catch {}
      this.o.root.dataset.dragging = "";
      this.wake(); // start pulling back
      return;
    }

    // Step by step, in world px at the current zoom, so the scene stays
    // under the finger while the zoom eases.
    d.last = { x: e.clientX, y: e.clientY };
    d.raw.x -= dx / this.zoom;
    d.raw.y -= dy / this.zoom;
    this.pos.x = this.rubber(d.raw.x, this.half.x, this.view.x);
    this.pos.y = this.rubber(d.raw.y, this.half.y, this.view.y);
    this.target.x = this.pos.x;
    this.target.y = this.pos.y;

    d.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    while (d.samples.length > 2 && e.timeStamp - d.samples[0].t > 100) d.samples.shift();
    this.wake();
  };

  private onUp = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    if (!d.active) return; // a click: let it through

    delete this.o.root.dataset.dragging;
    this.swallowNextClick();

    // Release velocity from the last ~100ms; a pause before lifting = no fling.
    const s = d.samples;
    const first = s[0];
    const last = s[s.length - 1];
    const span = last.t - first.t;
    let vx = 0;
    let vy = 0;
    if (span > 0 && e.timeStamp - last.t < 60) {
      vx = -(last.x - first.x) / span / this.zoom;
      vy = -(last.y - first.y) / span / this.zoom;
      const m = Math.hypot(vx, vy);
      if (m > MAX_FLING) {
        vx = (vx / m) * MAX_FLING;
        vy = (vy / m) * MAX_FLING;
      }
    }
    // Continuous hand-off: an exponential ease toward `pos + v/k` starts at
    // exactly velocity v (px/s).
    const k = this.reduce ? 60 : K_FLING;
    this.target.x = this.pos.x + (vx * 1000) / k;
    this.target.y = this.pos.y + (vy * 1000) / k;
    this.clampTo(this.target);
    this.k = k;
    this.wake();
  };

  /** Mouse only: touch has no resting cursor to lean against. */
  private onHover = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || this.reduce) return;
    mouse.x = Math.min(1, Math.max(-1, (e.clientX / this.view.x) * 2 - 1));
    mouse.y = Math.min(1, Math.max(-1, (e.clientY / this.view.y) * 2 - 1));
    if (!this.drag?.active && !this.o.root.inert) this.wake();
  };

  private onCancel = (e: PointerEvent) => {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    this.drag = null;
    delete this.o.root.dataset.dragging;
    this.clampTo(this.target);
    this.k = K_WHEEL;
    this.wake();
  };

  private swallowNextClick() {
    const swallow = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    // Capture on window runs before the router's document-level handler.
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    // Behind the sky the world is scenery: keys belong to the page above.
    if (this.o.root.inert) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest("input, textarea, select, [contenteditable], [data-menu-panel]")) return;
    const step = e.shiftKey ? 480 : 160;
    switch (e.key) {
      case "ArrowLeft":
        this.panBy(-step, 0, 10);
        break;
      case "ArrowRight":
        this.panBy(step, 0, 10);
        break;
      case "ArrowUp":
        this.panBy(0, -step, 10);
        break;
      case "ArrowDown":
        this.panBy(0, step, 10);
        break;
      case "Home":
      case "0":
        this.panTo({ x: 0, y: 0 }, 8);
        break;
      default:
        return;
    }
    e.preventDefault();
  };
}
