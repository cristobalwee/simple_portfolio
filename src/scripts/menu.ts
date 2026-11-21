/** Site menu: expanding surface, staggered content, theme switch. */
import { morph } from "./morph";

declare global {
  interface Window {
    __theme?: { apply: () => void; read: () => string | null };
  }
}

let teardown: (() => void) | null = null;

function setTheme(pref: string) {
  try {
    if (pref === "system") localStorage.removeItem("theme");
    else localStorage.setItem("theme", pref);
  } catch {}
  const apply = () => window.__theme?.apply();
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (document.startViewTransition && !calm) {
    // A plain root cross-fade; drop any morph name so nothing else is
    // captured separately.
    morph.release();
    document.startViewTransition(apply);
  } else apply();
}

function mount() {
  teardown?.();
  teardown = null;
  const root = document.querySelector<HTMLElement>("[data-menu]");
  if (!root) return;

  const toggle = root.querySelector<HTMLButtonElement>("[data-menu-toggle]")!;
  const panel = root.querySelector<HTMLElement>("[data-menu-panel]")!;
  const sw = root.querySelector<HTMLElement>("[data-theme-switch]")!;
  const ac = new AbortController();
  const { signal } = ac;

  // The surface grows out of the toggle; it needs the toggle's box.
  const size = () => {
    root.style.setProperty("--bw", `${toggle.offsetWidth}px`);
    root.style.setProperty("--bh", `${toggle.offsetHeight}px`);
  };
  size();

  const isOpen = () => root.hasAttribute("data-open");
  const setOpen = (open: boolean, { focus = true } = {}) => {
    if (open === isOpen()) return;
    root.toggleAttribute("data-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    panel.inert = !open;
    if (open && focus) panel.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true });
    if (!open && focus && root.contains(document.activeElement)) toggle.focus({ preventScroll: true });
  };

  const syncTheme = () => {
    const pref = document.documentElement.dataset.themePref ?? "system";
    sw.querySelectorAll<HTMLElement>("[data-value]").forEach((b, n) => {
      const on = b.dataset.value === pref;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
      if (on) sw.style.setProperty("--active", String(n));
    });
  };
  syncTheme();

  toggle.addEventListener("click", () => setOpen(!isOpen()), { signal });
  // Don't let presses on the menu start a canvas drag.
  root.addEventListener("pointerdown", (e) => e.stopPropagation(), { signal });
  root.addEventListener("wheel", (e) => isOpen() && e.stopPropagation(), { signal, passive: true });

  document.addEventListener(
    "pointerdown",
    (e) => isOpen() && !root.contains(e.target as Node) && setOpen(false, { focus: false }),
    { signal },
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && isOpen()) {
        e.preventDefault();
        setOpen(false);
      }
    },
    { signal },
  );

  sw.addEventListener(
    "click",
    (e) => {
      const b = (e.target as Element).closest<HTMLElement>("[data-value]");
      if (!b) return;
      setTheme(b.dataset.value!);
      syncTheme();
    },
    { signal },
  );
  sw.addEventListener(
    "keydown",
    (e) => {
      if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation(); // keep arrows from panning the canvas
      const opts = [...sw.querySelectorAll<HTMLElement>("[data-value]")];
      const cur = opts.findIndex((o) => o.getAttribute("aria-checked") === "true");
      const next = opts[(cur + (e.key === "ArrowRight" ? 1 : -1) + opts.length) % opts.length];
      next.click();
      next.focus();
    },
    { signal },
  );
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", syncTheme, { signal });

  // Leaving the page: snap shut so the old snapshot is clean.
  document.addEventListener(
    "astro:before-preparation",
    () => {
      root.setAttribute("data-instant", "");
      setOpen(false, { focus: false });
    },
    { signal },
  );

  teardown = () => ac.abort();
}

document.addEventListener("astro:page-load", mount);
