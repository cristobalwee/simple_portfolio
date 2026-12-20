/**
 * Writing sheet behavior. On desktop only the article column scrolls, and
 * wheel anywhere on the sheet drives it (unless the post list itself has
 * somewhere to go). Pressing the blurred world around the sheet closes it.
 */
export {};

let teardown: (() => void) | null = null;

function mount() {
  teardown?.();
  teardown = null;
  const sheet = document.querySelector<HTMLElement>("[data-sky]");
  if (!sheet) return;
  const article = sheet.querySelector<HTMLElement>("[data-scroll]")!;
  const nav = sheet.querySelector<HTMLElement>(".sky__nav");
  const ac = new AbortController();

  const articleScrolls = () => getComputedStyle(article).overflowY === "auto";
  const navCanScroll = (dy: number) =>
    !!nav && (dy > 0 ? nav.scrollTop + nav.clientHeight < nav.scrollHeight - 1 : nav.scrollTop > 0);

  sheet.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || !articleScrolls()) return;
      const t = e.target as Node;
      if (article.contains(t) || (nav?.contains(t) && navCanScroll(e.deltaY))) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? article.clientHeight : 1;
      article.scrollBy({ top: e.deltaY * unit, behavior: "instant" });
    },
    { passive: false, signal: ac.signal },
  );

  // The world behind is inert, so presses outside the sheet land on <body>.
  document.addEventListener(
    "click",
    (e) => {
      if (e.target !== document.body || document.querySelector("[data-menu][data-open]")) return;
      sheet.querySelector<HTMLAnchorElement>("[data-close]")?.click();
    },
    { signal: ac.signal },
  );

  teardown = () => ac.abort();
}

document.addEventListener("astro:page-load", mount);
