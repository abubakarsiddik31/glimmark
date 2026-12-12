/**
 * The home page runs the design kit (assets/system.js and its siblings) as plain scripts that start
 * once per document. VitePress would otherwise swap the home page and a docs page in place and leave
 * the kit unwired on a second visit, so a link that crosses between the two loads a new document.
 *
 * This module is evaluated when VitePress imports the theme, before its router registers its own
 * click handler, so the router sees the click as already handled.
 */
import { inBrowser, withBase } from "vitepress";

const home = withBase("/").replace(/\/$/, "");

/** The link's URL when it crosses between the home page and the docs, else null. */
function crossing(target: EventTarget | null): URL | null {
  if (!(target instanceof Element)) return null;
  const link = target.closest<HTMLAnchorElement>("a[href]");
  if (!link || link.hasAttribute("download") || link.hasAttribute("target")) return null;
  if (link.closest(".vp-raw")) return null;
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin) return null;
  const from = location.pathname.replace(/\/$/, "");
  const to = url.pathname.replace(/\/$/, "");
  return to !== from && (from === home || to === home) ? url : null;
}

if (inBrowser) {
  window.addEventListener(
    "click",
    (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const url = crossing(event.target);
      if (!url) return;
      event.preventDefault();
      location.assign(url.href);
    },
    { capture: true },
  );
}
