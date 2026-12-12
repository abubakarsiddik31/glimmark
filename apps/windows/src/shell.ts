/** Keyboard shortcuts and link handling that make the web app feel at home in a desktop window. */

export type ShellShortcut = "open" | "close-document" | "fullscreen";

interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/**
 * The window-level shortcuts: Ctrl+O opens PDFs, Ctrl+W closes the document, F11 toggles full
 * screen. Everything else (Ctrl+F, Ctrl+P, Ctrl+S, zoom, ...) stays with the shared reader, so the
 * keys match the web app.
 */
export function shortcutFor(e: KeyLike): ShellShortcut | undefined {
  if (e.altKey) return undefined;
  if (e.key === "F11" && !e.ctrlKey && !e.metaKey && !e.shiftKey) return "fullscreen";
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
    const key = e.key.toLowerCase();
    if (key === "o") return "open";
    if (key === "w") return "close-document";
  }
  return undefined;
}

/**
 * Where a click on a link should go, when it should leave the app: the address of an `http`,
 * `https` or `mailto` link that is not on `origin`. Undefined for in-app links and anything else.
 */
export function externalHref(href: string, origin: string): string | undefined {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return undefined;
  }
  if (url.protocol === "mailto:") return url.href;
  if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
  return url.origin === new URL(origin).origin ? undefined : url.href;
}
