/**
 * Agentation annotation toolbar — development only. Loaded through a
 * `import.meta.env.DEV` guard in app.ts, so neither React nor the toolbar
 * ever reaches the production bundle.
 *
 * The router replaces <body> children on every navigation; the toolbar's
 * container is re-attached after each swap so its React tree (and any
 * in-progress annotations) survive.
 */
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { Agentation } from "agentation";

const host = document.createElement("div");
host.id = "agentation-root";
createRoot(host).render(createElement(Agentation, { endpoint: "http://localhost:4747" }));

const attach = () => {
  if (!host.isConnected) document.body.append(host);
};
attach();
document.addEventListener("astro:after-swap", attach);
