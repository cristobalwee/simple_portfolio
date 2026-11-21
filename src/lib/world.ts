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
