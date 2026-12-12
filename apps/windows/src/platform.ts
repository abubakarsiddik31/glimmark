import type { PlatformAdapter } from "@glimmark/app";
import { createExporter } from "./exporter";
import { createNativeFolderSupport } from "./folder";
import type { Native } from "./native";
import { pickPdfs, type OpenFilesHub } from "./pdfs";

/**
 * The Windows shell as a `PlatformAdapter`: native dialogs, a sync folder that survives restarts
 * without prompting, files from "Open with", and native save and print.
 */
export function createWindowsPlatform(native: Native, hub: OpenFilesHub): PlatformAdapter {
  return {
    platform: "windows",
    pickPdfs: () => pickPdfs(native),
    onOpenFiles: hub.onOpenFiles,
    ...createNativeFolderSupport(native),
    exporter: createExporter(native),
  };
}
