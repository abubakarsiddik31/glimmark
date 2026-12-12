import type { PlatformAdapter, SyncFolder } from "@glimmark/app";
import type { GlimmarkSafPlugin } from "./api";
import { toSafError } from "./errors";
import { folderNameFromUri } from "./names";
import { createChangeGate, type ChangeGateOptions } from "./changeGate";
import { SafFolder, type SafFolderOptions } from "./safFolder";

type FolderPlugin = Pick<
  GlimmarkSafPlugin,
  | "pickDirectory"
  | "checkPermission"
  | "releasePermission"
  | "listFiles"
  | "readFile"
  | "writeFile"
  | "watchFolder"
  | "unwatchFolder"
  | "addListener"
>;

/** Where the chosen folder is remembered. Capacitor Preferences in the app, a Map in tests. */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export const SAVED_FOLDER_KEY = "glimmark.syncFolder.v1";

interface SavedFolder {
  uri: string;
  name: string;
}

export function parseSavedFolder(text: string | null): SavedFolder | undefined {
  if (!text) return undefined;
  try {
    const value = JSON.parse(text) as Partial<SavedFolder> | null;
    if (!value || typeof value.uri !== "string" || !value.uri.startsWith("content://")) {
      return undefined;
    }
    return { uri: value.uri, name: value.name || folderNameFromUri(value.uri) };
  } catch {
    return undefined;
  }
}

type FolderSupport = Pick<
  PlatformAdapter,
  "pickSyncFolder" | "restoreSyncFolder" | "forgetSyncFolder"
>;

export interface AndroidFolderOptions {
  plugin: FolderPlugin;
  store: KeyValueStore;
  folder?: SafFolderOptions;
  /** Tuning for reacting to the provider's change signals; the defaults suit the app. */
  watch?: Pick<ChangeGateOptions, "quietMs" | "debounceMs" | "minGapMs">;
}

/**
 * The sync folder on Android: a tree the reader picked in the system file picker (for Google
 * Drive, a folder inside the Drive app's own document provider). Android keeps the grant across
 * restarts, and we keep the URI. If the grant is gone (storage cleared, access revoked, the folder
 * deleted) `state()` says `needs-permission` and `requestAccess()` opens the picker again.
 */
export function createAndroidFolderSupport(options: AndroidFolderOptions): FolderSupport {
  const { plugin, store } = options;

  async function choose(initialUri?: string): Promise<SavedFolder | undefined> {
    try {
      const result = await plugin.pickDirectory(initialUri ? { initialUri } : undefined);
      if (!result.uri) return undefined;
      return { uri: result.uri, name: result.name || folderNameFromUri(result.uri) };
    } catch (error) {
      throw toSafError(error);
    }
  }

  const remember = (folder: SavedFolder) => store.set(SAVED_FOLDER_KEY, JSON.stringify(folder));
  const giveBack = (uri: string) => plugin.releasePermission({ uri }).catch(() => undefined);

  function wrap(saved: SavedFolder): SyncFolder {
    let current = saved;
    const folder = new SafFolder(plugin, () => current.uri, options.folder);
    const listeners = new Set<() => void>();
    let stopWatching: (() => void) | undefined;

    const startWatching = () => {
      const gate = createChangeGate({
        onChange: () => listeners.forEach((listener) => listener()),
        sinceActivity: () => folder.sinceActivity(),
        ...options.watch,
      });
      const subscription = plugin
        .addListener("folderChanged", () => gate.changed())
        .catch(() => undefined);
      plugin.watchFolder({ uri: current.uri }).catch(() => undefined);
      stopWatching = () => {
        gate.cancel();
        void subscription.then((handle) => handle?.remove());
        void plugin.unwatchFolder().catch(() => undefined);
      };
    };

    return {
      get name() {
        return current.name;
      },
      folder,
      onChange(listener) {
        listeners.add(listener);
        if (listeners.size === 1) startWatching();
        return () => {
          listeners.delete(listener);
          if (listeners.size === 0) {
            stopWatching?.();
            stopWatching = undefined;
          }
        };
      },
      async state() {
        try {
          return (await plugin.checkPermission({ uri: current.uri })).granted
            ? "ready"
            : "needs-permission";
        } catch {
          return "needs-permission";
        }
      },
      async requestAccess() {
        const picked = await choose(current.uri);
        if (!picked) return false;
        // Choosing again may land on a different folder. That is fine: it becomes the sync folder.
        if (picked.uri !== current.uri) await giveBack(current.uri);
        const moved = picked.uri !== current.uri;
        current = picked;
        folder.invalidate();
        if (moved && stopWatching) {
          stopWatching();
          startWatching();
        }
        await remember(picked);
        return true;
      },
    };
  }

  return {
    async pickSyncFolder() {
      const previous = parseSavedFolder(await store.get(SAVED_FOLDER_KEY));
      const picked = await choose(previous?.uri);
      if (!picked) return undefined;
      await remember(picked);
      // Android keeps only a limited number of folder grants per app: give the old one back.
      if (previous && previous.uri !== picked.uri) await giveBack(previous.uri);
      return wrap(picked);
    },
    async restoreSyncFolder() {
      const saved = parseSavedFolder(await store.get(SAVED_FOLDER_KEY));
      return saved ? wrap(saved) : undefined;
    },
    async forgetSyncFolder() {
      const saved = parseSavedFolder(await store.get(SAVED_FOLDER_KEY));
      await store.remove(SAVED_FOLDER_KEY);
      if (saved) await giveBack(saved.uri);
    },
  };
}
