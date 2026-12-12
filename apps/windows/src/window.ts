import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Native } from "./native";
import { pickPdfs, type OpenFilesHub } from "./pdfs";
import { externalHref, shortcutFor } from "./shell";

function toggleFullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen().catch(() => undefined);
}

/** Back to the library, the same as the toolbar's back button. */
function closeDocument(): void {
  document.querySelector<HTMLButtonElement>('button[aria-label="Back to library"]')?.click();
}

/**
 * Window behavior that is not part of the shared app: desktop shortcuts, links that open in the
 * default browser, and a window title that follows the page title (the open document's name).
 */
export function installWindowBehavior(native: Native, hub: OpenFilesHub): void {
  window.addEventListener("keydown", (e) => {
    const shortcut = shortcutFor(e);
    if (!shortcut) return;
    e.preventDefault();
    if (shortcut === "fullscreen") toggleFullscreen();
    else if (shortcut === "close-document") closeDocument();
    else void pickPdfs(native).then(hub.deliver, () => undefined);
  });

  const openOutside = (url: string) => void native.invoke("open_external", { url }).catch(() => {});

  document.addEventListener(
    "click",
    (e) => {
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
      const url = link && externalHref(link.getAttribute("href") ?? "", location.origin);
      if (!url) return;
      e.preventDefault();
      openOutside(url);
    },
    true,
  );
  window.open = (url) => {
    const target = url && externalHref(String(url), location.origin);
    if (target) openOutside(target);
    return null;
  };

  const title = () => void getCurrentWindow().setTitle(document.title || "Glimmark");
  const titleElement = document.querySelector("title");
  if (titleElement) new MutationObserver(title).observe(titleElement, { childList: true });
}
