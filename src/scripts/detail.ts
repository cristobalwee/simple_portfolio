/**
 * Detail page behavior: closing returns to the canvas. When the canvas is the
 * previous history entry we go *back* (so the browser history stays clean and
 * the morph reverses onto the camera position we saved); otherwise — e.g. a
 * direct visit — we navigate forward to "/".
 */
import { nav } from "./nav";

let teardown: (() => void) | null = null;

function mount() {
  teardown?.();
  teardown = null;
  const page = document.querySelector<HTMLElement>("[data-detail]");
  if (!page) return;
  const ac = new AbortController();
  // Arrived by pushing forward from the canvas → the canvas is one entry back.
  const cameFromCanvas = nav.from === "/" && nav.direction === "forward";
  const close = page.querySelector<HTMLAnchorElement>("[data-close]");

  const onClose = (e?: Event) => {
    if (!cameFromCanvas) return; // plain link to "/" handles it
    e?.preventDefault();
    e?.stopImmediatePropagation();
    history.back();
  };

  close?.addEventListener("click", onClose, { signal: ac.signal });

  // Desktop: only the image panel scrolls. Wheel anywhere on the page scrolls
  // it, and it takes focus so keys (space, arrows, page up/down) do too.
  const scroller = page.querySelector<HTMLElement>("[data-scroll]");
  const info = page.querySelector<HTMLElement>(".detail__info");
  const panelScrolls = () => !!scroller && getComputedStyle(scroller).overflowY === "auto";
  // Can the info column (only on very short screens) scroll further this way?
  const infoCanScroll = (dy: number) =>
    !!info &&
    (dy > 0 ? info.scrollTop + info.clientHeight < info.scrollHeight - 1 : info.scrollTop > 0);
  if (panelScrolls()) scroller!.focus({ preventScroll: true });
  page.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || !panelScrolls()) return;
      const t = e.target as Node;
      // The panel scrolls natively; an overflowing info column scrolls to its
      // end first, then hands the wheel to the panel.
      if (scroller!.contains(t) || (info?.contains(t) && infoCanScroll(e.deltaY))) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? scroller!.clientHeight : 1;
      scroller!.scrollBy({ top: e.deltaY * unit, behavior: "instant" });
    },
    { passive: false, signal: ac.signal },
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (cameFromCanvas) onClose(e);
      else close?.click();
    },
    { signal: ac.signal },
  );
  teardown = () => ac.abort();
}

document.addEventListener("astro:page-load", mount);
