/**
 * Pages off the canvas (work details, writing, about) close back onto it.
 * When the canvas is the previous history entry we go *back* (so history
 * stays clean and the camera lands where it was); otherwise — e.g. a direct
 * visit — the `[data-close]` link navigates forward to "/". Escape does the
 * same unless something else (the menu) claims it first.
 */
import { nav } from "./nav";

let teardown: (() => void) | null = null;

function mount() {
  teardown?.();
  teardown = null;
  const close = document.querySelector<HTMLAnchorElement>("[data-close]");
  if (!close) return;
  const ac = new AbortController();
  // Arrived by pushing forward from the canvas → the canvas is one entry back.
  const cameFromCanvas = nav.from === "/" && nav.direction === "forward";

  const onClose = (e?: Event) => {
    if (!cameFromCanvas) return; // plain link to "/" handles it
    e?.preventDefault();
    e?.stopImmediatePropagation();
    history.back();
  };

  close.addEventListener("click", onClose, { signal: ac.signal });
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector("[data-menu][data-open]")) return;
      if (cameFromCanvas) onClose(e);
      else close.click();
    },
    { signal: ac.signal },
  );

  // Scrolling pages hand keyboard scrolling to their main scroller.
  document.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
  teardown = () => ac.abort();
}

document.addEventListener("astro:page-load", mount);
