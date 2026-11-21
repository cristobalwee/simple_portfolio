import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

/** A world-space placement. Coordinates are CSS px relative to the origin
 *  (0,0), which always sits at the viewport center on load. `x`/`y` are the
 *  island's top-left corner; `w` is its width (height follows the cover's
 *  aspect ratio). `side` is where the island's pointer rests while in view —
 *  always the same small gap from the island's edge (or corner, for
 *  diagonals). Defaults to the side facing the origin. The scene is the same
 *  on every device; phones render it at a smaller scale. */
const side = z.enum(["n", "ne", "e", "se", "s", "sw", "w", "nw"]);
const placement = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  side: side.optional(),
});

const image = z.object({
  src: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  alt: z.string(),
});

const work = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/work" }),
  schema: z.object({
    title: z.string(),
    /** Label on the canvas tag; defaults to `title`. */
    label: z.string().optional(),
    order: z.number().int(),
    year: z.number().int(),
    discipline: z.string(),
    summary: z.string(),
    tags: z.array(z.string()),
    technology: z.string(),
    link: z.string().url().optional(),
    /** Name of an accent token in tokens.css (`--accent-<name>`). */
    accent: z.enum([
      "red", "green", "blue", "indigo", "mint", "yellow", "purple", "orange", "pink", "teal",
    ]),
    /** The island image. It is also the first detail image and the shared
     *  element that morphs between routes, so it must be the same URL. */
    cover: image,
    images: z.array(image).default([]),
    island: placement,
  }),
});

const writing = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/writing" }),
  schema: z.object({
    title: z.string(),
    date: z.string(),
    description: z.string(),
  }),
});

export const collections = { work, writing };
