import type { PlatformAdapter, SyncFolder } from "@glimmark/app";
import type { FolderAdapter } from "@glimmark/core";
import { toError, type Native } from "./native";
import { badPdfCopyName, badReadName, badWriteName } from "./names";

/** What `folder_current` and `folder_pick` answer with. */
export interface FolderInfo {
  path: string;
  name: string;
  /** False when the folder is gone (a drive that is not mounted, a deleted folder). */
  available: boolean;
}

type FolderSupport = Pick<
  PlatformAdapter,
  "pickSyncFolder" | "restoreSyncFolder" | "forgetSyncFolder"
>;

async function call<T>(native: Native, command: string, args?: Record<string, unknown>) {
  try {
    return await native.invoke<T>(command, args);
  } catch (thrown) {
    throw toError(thrown);
  }
}

function reject(reason: string): never {
  const error = new Error(reason);
  error.name = "TypeError";
  throw error;
}

/**
 * The sync folder, reached through Tauri commands. The shell knows which folder it is; the page
 * only names files in it.
 */
export function createNativeFolder(native: Native): FolderAdapter {
  return {
    list: () => call<string[]>(native, "folder_list"),
    async read(name) {
      const bad = badReadName(name);
      if (bad) reject(bad);
      return (await call<string | null>(native, "folder_read", { name })) ?? undefined;
    },
    async write(name, content) {
      const bad = badWriteName(name);
      if (bad) reject(bad);
      await call<void>(native, "folder_write", { name, content });
    },
    async readBytes(name) {
      const bad = badPdfCopyName(name);
      if (bad) reject(bad);
      const bytes = new Uint8Array(await call<ArrayBuffer>(native, "folder_read_bytes", { name }));
      // The shell answers with nothing when the copy is not there (yet).
      return bytes.length > 0 ? bytes : undefined;
    },
    async writeBytes(name, data) {
      const bad = badPdfCopyName(name);
      if (bad) reject(bad);
      try {
        // Header values are ASCII; copy names are, but encode anyway like every other header.
        await native.invokeBytes<void>("folder_write_bytes", data, {
          "x-glimmark-name": encodeURIComponent(name),
        });
      } catch (thrown) {
        throw toError(thrown);
      }
    },
    async remove(name) {
      const bad = badPdfCopyName(name);
      if (bad) reject(bad);
      await call<void>(native, "folder_remove", { name });
    },
  };
}

/** Another device's file arrived: tell `listener`. The shell debounces bursts of changes. */
function watchFolder(native: Native, listener: () => void): () => void {
  let stopped = false;
  let stop: (() => void) | undefined;
  void native.listen("folder-changed", listener).then((unlisten) => {
    if (stopped) unlisten();
    else stop = unlisten;
  });
  return () => {
    stopped = true;
    stop?.();
  };
}

function wrap(native: Native, info: FolderInfo): SyncFolder {
  return {
    name: info.name,
    folder: createNativeFolder(native),
    // A native folder needs no permission after a restart. If its drive is not there yet (Google
    // Drive for desktop is still starting) syncing reports "can't be found" and retries by itself.
    state: async () => "ready",
    requestAccess: async () => true,
    onChange: (listener) => watchFolder(native, listener),
  };
}

/**
 * Folder choosing on Windows: the native folder dialog (opened on Google Drive when it is
 * installed), a path remembered by the shell across restarts, no prompts.
 */
export function createNativeFolderSupport(native: Native): FolderSupport {
  return {
    async pickSyncFolder() {
      const picked = await call<FolderInfo | null>(native, "folder_pick");
      return picked ? wrap(native, picked) : undefined;
    },
    async restoreSyncFolder() {
      const current = await call<FolderInfo | null>(native, "folder_current");
      return current ? wrap(native, current) : undefined;
    },
    async forgetSyncFolder() {
      await call<void>(native, "folder_forget");
    },
  };
}
