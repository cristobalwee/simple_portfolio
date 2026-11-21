/**
 * Shared-element morph between an island and its detail hero.
 *
 * Exactly one element per page carries a `view-transition-name` during a
 * navigation. Naming every island up front would make the browser snapshot
 * each of them separately on every transition — wasted work and stray
 * exit animations — so names are claimed on demand and released before the
 * next claim. Detail heroes carry their name statically (see [slug].astro).
 */
import type { TransitionBeforePreparationEvent } from "astro:transitions/client";
import { morphName, slugFromPath } from "~/lib/world";

let named: HTMLElement | null = null;

/** Visible in the window and, if it lives in a scroll panel, in that panel. */
const inViewport = (el: Element) => {
  const r = el.getBoundingClientRect();
  const box = el.closest("[data-scroll]")?.getBoundingClientRect();
  const top = Math.max(0, box?.top ?? 0);
  const bottom = Math.min(innerHeight, box?.bottom ?? innerHeight);
  return r.bottom > top && r.right > 0 && r.top < bottom && r.left < innerWidth;
};

export const morph = {
  /** Slug of the detail page being navigated away from, if any. */
  leaving: null as string | null,

  claim(el: HTMLElement | null, slug: string) {
    this.release();
    if (!el) return;
    el.style.viewTransitionName = morphName(slug);
    named = el;
  },

  release() {
    if (named) named.style.viewTransitionName = "";
    named = null;
  },

  /**
   * Make sure the incoming hero is decoded before the old snapshot is taken,
   * so the new side of the morph never paints a blank frame. The image is
   * already cached from the canvas, so this costs a few ms at most.
   */
  preloadFor(e: TransitionBeforePreparationEvent) {
    const load = e.loader;
    e.loader = async () => {
      await load();
      const src = e.newDocument?.querySelector("[data-morph]")?.getAttribute("src");
      if (!src) return;
      const img = new Image();
      img.src = src;
      await Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 250))]);
    };
  },
};

document.addEventListener("astro:before-preparation", (e) => {
  morph.leaving = slugFromPath(e.from.pathname);
  // Leaving a detail page whose hero is scrolled away: don't morph from
  // off-screen, just let the pages cross-fade.
  const hero = document.querySelector<HTMLElement>("[data-detail] [data-morph]");
  if (hero && !inViewport(hero)) hero.style.viewTransitionName = "none";
});
