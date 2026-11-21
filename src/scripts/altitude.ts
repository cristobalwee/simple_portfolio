/**
 * Altitude choreography for navigations between levels (see depthOf).
 *
 * Writes the move onto <html> so CSS can drive it (transitions.css):
 *   data-altitude   "down" (deeper), "up" (higher) or "level" (same depth)
 *   data-alt-from   "sky" | "world" | "work" | "deep" — where we came from
 *   data-alt-keep   present when the world is on both pages (it persists,
 *                   so its live animation replaces the root snapshot)
 *   data-alt-phase  "out" on the page being left, "in" on the one arriving.
 *                   Live arrival rules must require "in": the old page
 *                   carries the same direction while it plays its exit.
 *
 * The menu is identical on every level, so it's named for the move and holds
 * still above the sheet instead of riding (and being covered by) the levels.
 *
 * The router replaces <html> attributes on swap, so they're written before
 * the old snapshot and again in `astro:after-swap`, before the new one. They
 * stay until the next navigation: live entrance keyframes are gated on them
 * and end on the element's resting style, so nothing jumps when they go.
 */
import type { TransitionBeforePreparationEvent } from "astro:transitions/client";
import { depthOf, hasWorld, slugFromPath } from "~/lib/world";

/**
 * Let a live exit choreography play out on the old page — while the next
 * page loads — before the old snapshot is taken. Callers start it by setting
 * `data-exit` on `root`; keyframes named `exit-*` are the ones waited on.
 *
 * `lead` hands over that many ms before the last exit ends: use it when an
 * exit's tail is invisible (or nearly still), so the next level starts the
 * moment there's nothing left to watch instead of after a pause.
 */
export function holdFor(e: TransitionBeforePreparationEvent, root: Element, lead = 0) {
  const load = e.loader;
  e.loader = async () => {
    const remaining = root
      .getAnimations({ subtree: true })
      .filter((a) => a instanceof CSSAnimation && a.animationName.startsWith("exit-"))
      .map((a) => (a.effect?.getComputedTiming().endTime as number) - Number(a.currentTime ?? 0));
    const wait = Math.min(2500, Math.max(0, Math.max(0, ...remaining) - lead));
    await Promise.all([load(), new Promise((r) => setTimeout(r, wait))]);
  };
}

let attrs: Record<string, string> | null = null;

const levelName = (path: string) => {
  const d = depthOf(path);
  return d < 0 ? "sky" : d > 0 ? "deep" : slugFromPath(path) ? "work" : "world";
};

const write = (phase: "out" | "in") => {
  const root = document.documentElement;
  for (const k of ["altitude", "altFrom", "altKeep", "altPhase"]) delete root.dataset[k];
  if (attrs) Object.assign(root.dataset, attrs, { altPhase: phase });
  const menu = document.querySelector<HTMLElement>("[data-menu]");
  if (menu) menu.style.viewTransitionName = attrs ? "menu" : "";
};

document.addEventListener("astro:before-preparation", (e) => {
  const from = e.from.pathname;
  const to = e.to.pathname;
  const a = depthOf(from);
  const b = depthOf(to);
  // World ↔ work detail is the morph's job.
  if (a === 0 && b === 0) attrs = null;
  else {
    attrs = {
      altitude: b > a ? "down" : b < a ? "up" : "level",
      altFrom: levelName(from),
    };
    if (hasWorld(from) && hasWorld(to)) attrs.altKeep = "";
  }
  write("out");
  // Leaving the level below: its text sinks back into the page first.
  const deep = document.querySelector<HTMLElement>("[data-deep]");
  if (deep && attrs) {
    deep.dataset.exit = "ascend";
    // The masked text barely moves through the end of its ease.
    holdFor(e, deep, 160);
  }
});

document.addEventListener("astro:after-swap", () => write("in"));
