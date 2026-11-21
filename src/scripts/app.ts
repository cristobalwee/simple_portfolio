/**
 * Client entry, loaded once per visit on every page. Each module wires itself
 * to Astro's router events and mounts/unmounts against whatever page is
 * currently in the DOM. Order matters: `nav`, `morph` and `altitude` must
 * observe a navigation before the page modules react to it.
 */
import "./nav";
import "./morph";
import "./altitude";
import "./canvas";
import "./detail";
import "./close";
import "./writing";
import "./menu";

if (import.meta.env.DEV) import("./dev/agentation");
