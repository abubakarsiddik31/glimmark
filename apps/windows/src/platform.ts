import type { PlatformAdapter } from "@glimmark/app";
import { createExporter } from "./exporter";
import { createNativeFolderSupport } from "./folder";
import type { Native } from "./native";
import { pickPdfs, type OpenFilesHub } from "./pdfs";

export type DesktopOs = "windows" | "macos";

/** Which desktop the shell is running on. WKWebView (macOS) says "Macintosh" in its user agent. */
export function desktopOs(userAgent: string): DesktopOs {
  return /Macintosh|Mac OS X/.test(userAgent) ? "macos" : "windows";
}

/**
 * The desktop (Tauri) shell as a `PlatformAdapter`: native dialogs, a sync folder that survives
 * restarts without prompting, files from "Open with", and native save and print.
 */
export function createDesktopPlatform(
  native: Native,
  hub: OpenFilesHub,
  os: DesktopOs = "windows",
): PlatformAdapter {
  return {
    platform: os,
    pickPdfs: () => pickPdfs(native),
    onOpenFiles: hub.onOpenFiles,
    ...createNativeFolderSupport(native),
    exporter: createExporter(native, { printInPreview: os === "macos" }),
  };
}
