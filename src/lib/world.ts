/**
 * World geometry shared by the server render and the client engine.
 * The world is centered on the origin; these are its full extents in px.
 * It is the same scene on every device; small screens just see less of it.
 */
export const WORLD = { width: 2920, height: 1980 } as const;

/** Name shared by an island image and its detail hero for the morph. */
export const morphName = (slug: string) => `work-${slug}`;

export const workHref = (slug: string) => `/work/${slug}/`;

export const slugFromPath = (pathname: string): string | null =>
  pathname.match(/^\/work\/([^/]+)\/?$/)?.[1] ?? null;

/**
 * Altitude of a route, used to choreograph navigations between levels:
 * writing floats above the world (−1, near the clouds), work details sit just
 * over it (0), about lies beneath it (+1).
 */
export const depthOf = (pathname: string) =>
  pathname.startsWith("/writing") ? -1 : pathname.startsWith("/about") ? 1 : 0;

/** Routes that render the world (live on the canvas, or behind the sky). */
export const hasWorld = (pathname: string) => pathname === "/" || pathname.startsWith("/writing");

export const writingHref = (slug: string) => `/writing/${slug}/`;
