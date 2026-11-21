/** Tracks where the current page was reached from. */
export const nav = {
  /** Path of the previous page in this visit (null on a fresh load). */
  from: null as string | null,
  direction: null as "forward" | "back" | null,
};

document.addEventListener("astro:before-preparation", (e) => {
  nav.from = e.from.pathname;
  nav.direction = e.direction === "back" ? "back" : "forward";
});
