import { FileSystemAccessFolder } from "@glimmark/core";
import type { PickedFolder } from "./platform";

type DirectoryPicker = (options?: {
  mode?: "read" | "readwrite";
  id?: string;
}) => Promise<FileSystemDirectoryHandle>;

/** Folder picker for Chromium browsers and the Tauri webview. Undefined where unsupported. */
export const browserPickSyncFolder: (() => Promise<PickedFolder | undefined>) | undefined =
  typeof window !== "undefined" && "showDirectoryPicker" in window
    ? async () => {
        try {
          const pick = (window as unknown as { showDirectoryPicker: DirectoryPicker })
            .showDirectoryPicker;
          const dir = await pick.call(window, { mode: "readwrite", id: "glimmark-sync" });
          return { name: dir.name, folder: new FileSystemAccessFolder(dir) };
        } catch (e) {
          if ((e as DOMException).name === "AbortError") return undefined;
          throw e;
        }
      }
    : undefined;
