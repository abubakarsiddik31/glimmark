import { FileSystemAccessFolder } from "@glimmark/core";
import { openDB } from "idb";
import type { PlatformAdapter, SyncFolder } from "./platform";

type FolderSupport = Pick<
  PlatformAdapter,
  "pickSyncFolder" | "restoreSyncFolder" | "forgetSyncFolder"
>;

/** The permission methods exist in Chromium but are not in every TypeScript DOM lib. */
interface PermissionedHandle extends FileSystemDirectoryHandle {
  queryPermission(descriptor: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission(descriptor: { mode: "readwrite" }): Promise<PermissionState>;
}

const DB = "glimmark-folder";
const STORE = "handles";
const KEY = "sync";

const db = () =>
  openDB(DB, 1, {
    upgrade(d) {
      d.createObjectStore(STORE);
    },
  });

function wrap(dir: FileSystemDirectoryHandle): SyncFolder {
  const handle = dir as PermissionedHandle;
  const mode = { mode: "readwrite" } as const;
  return {
    name: dir.name,
    folder: new FileSystemAccessFolder(dir),
    // Handles without the permission API (e.g. the origin-private file system) are always usable.
    async state() {
      if (!handle.queryPermission) return "ready";
      return (await handle.queryPermission(mode)) === "granted" ? "ready" : "needs-permission";
    },
    async requestAccess() {
      if (!handle.requestPermission) return true;
      return (await handle.requestPermission(mode)) === "granted";
    },
  };
}

/**
 * Folder picking for Chromium browsers and the Tauri webview. The chosen folder is remembered in
 * IndexedDB; after a restart the browser asks for one click to allow access again.
 * `pickDirectory` can be replaced (for example in tests or dev) with any directory handle source.
 */
export function createFolderSupport(
  pickDirectory?: () => Promise<FileSystemDirectoryHandle>,
): FolderSupport | undefined {
  if (!pickDirectory) return undefined;
  return {
    async pickSyncFolder() {
      let dir: FileSystemDirectoryHandle;
      try {
        dir = await pickDirectory();
      } catch (e) {
        if ((e as DOMException).name === "AbortError") return undefined;
        throw e;
      }
      await (await db()).put(STORE, dir, KEY);
      return wrap(dir);
    },
    async restoreSyncFolder() {
      const dir = (await (await db()).get(STORE, KEY)) as FileSystemDirectoryHandle | undefined;
      return dir ? wrap(dir) : undefined;
    },
    async forgetSyncFolder() {
      await (await db()).delete(STORE, KEY);
    },
  };
}

type DirectoryPicker = (options: {
  mode: "readwrite";
  id: string;
}) => Promise<FileSystemDirectoryHandle>;

const nativePicker =
  typeof window !== "undefined" && "showDirectoryPicker" in window
    ? () =>
        (window as unknown as { showDirectoryPicker: DirectoryPicker }).showDirectoryPicker({
          mode: "readwrite",
          id: "glimmark-sync",
        })
    : undefined;

/** Folder support using the browser's own folder picker, or undefined where it doesn't exist. */
export const browserFolderSupport = createFolderSupport(nativePicker);
