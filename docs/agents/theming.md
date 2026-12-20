# Theming

## How it works

- `src/styles/tokens.css` defines every color for **dark** (default, on
  `:root` and `[data-theme="dark"]`) and **light** (`[data-theme="light"]`).
- An inline script in `Base.astro`'s `<head>` resolves the theme **before
  first paint**: a saved choice in `localStorage.theme` (`light` | `dark`),
  else the OS preference. It writes `data-theme` (resolved) and
  `data-theme-pref` (`system` | `light` | `dark`) on `<html>`, updates
  `<meta name="theme-color">`, follows OS changes, and re-applies after every
  client-side swap (the router replaces `<html>` attributes).
- The menu's segmented control (System / Light / Dark) writes the preference
  and swaps the theme inside a root view transition (a cross-fade), skipping
  the animation for reduced motion.

## Rules

- **Never hard-code a color** in a component. Use a semantic token (`--bg`,
  `--fg`, `--fg-muted`, `--fg-subtle`, `--surface`, `--surface-hover`,
  `--surface-sunken`, `--line`, `--line-strong`, `--dot`, `--shadow`,
  `--inverse-*`, `--bg-deep` for the about level, `--sheet`/`--sheet-shadow` for the
  writing sheet, `--haze` for the tint over the blurred world) or an accent.
- **Add tokens in pairs.** Any new token gets a value in both themes.
- `--ink-invert` is not a themed color: it is white on purpose, for marks
  drawn with `mix-blend-mode: difference` (see canvas.md, "Fixed marks").
- **Accents** (`--accent-red|green|blue|indigo|mint|yellow|purple`) color tags
  and minimap marks; text on them uses `--on-accent`. A project picks one via
  `accent:` in its frontmatter. Light-mode accents are tuned separately, not
  just reused.
- Images can't follow the theme; choose covers that read on both backgrounds
  (the island sits on `--surface-sunken` while loading).
- `color-scheme` is set per theme so native controls and scrollbars match.
