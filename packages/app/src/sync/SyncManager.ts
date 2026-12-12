import {
  FolderCatalog,
  FolderRemoteStore,
  syncDocument,
  type CatalogEntry,
  type FolderAdapter,
  type GlimmarkDoc,
  type LocalStore,
} from "@glimmark/core";
import { clock } from "../clock";

export type SyncStatus =
  | { kind: "off" }
  | { kind: "needs-permission" }
  | { kind: "idle"; lastSynced?: number }
  | { kind: "syncing"; lastSynced?: number }
  | { kind: "error"; message: string; lastSynced?: number };

type Listener = () => void;

/**
 * Keeps local highlights and the sync folder in step.
 *
 * Calls are queued one at a time so two syncs never overlap, and every sync is safe to repeat.
 * Documents changed by another device are announced through `onDocUpdated`, so an open reader
 * can pick them up.
 */
export class SyncManager {
  private remote?: FolderRemoteStore;
  private catalog?: FolderCatalog;
  private shelf: ReadonlyMap<string, CatalogEntry> = new Map();
  private status: SyncStatus = { kind: "off" };
  private lastSynced?: number;
  private queue: Promise<void> = Promise.resolve();
  private readonly statusListeners = new Set<Listener>();
  private readonly shelfListeners = new Set<Listener>();
  private readonly docListeners = new Set<(doc: GlimmarkDoc) => void>();

  constructor(
    private readonly local: LocalStore,
    private readonly deviceId: string,
    private readonly now: () => number = Date.now,
    /** This device's library, published to the folder so other devices can list it. */
    private readonly library?: () => Promise<CatalogEntry[]>,
  ) {}

  /** `folder` undefined means sync is off, or waiting for the user to grant access again. */
  setFolder(folder: FolderAdapter | undefined, waitingForPermission = false): void {
    this.remote = folder ? new FolderRemoteStore(folder, this.deviceId) : undefined;
    this.catalog = folder ? new FolderCatalog(folder, this.deviceId) : undefined;
    // What another folder listed says nothing about this one.
    if (this.shelf.size > 0) this.setShelf(new Map());
    this.lastSynced = undefined;
    this.setStatus(
      folder ? { kind: "idle" } : { kind: waitingForPermission ? "needs-permission" : "off" },
    );
  }

  getStatus = (): SyncStatus => this.status;

  subscribe = (listener: Listener): (() => void) => {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  };

  onDocUpdated(listener: (doc: GlimmarkDoc) => void): () => void {
    this.docListeners.add(listener);
    return () => this.docListeners.delete(listener);
  }

  /** Every document any device has, this one's included. Empty until the first sync. */
  getShelf = (): ReadonlyMap<string, CatalogEntry> => this.shelf;

  subscribeShelf = (listener: Listener): (() => void) => {
    this.shelfListeners.add(listener);
    return () => this.shelfListeners.delete(listener);
  };

  syncDoc(fingerprint: string): Promise<void> {
    return this.run([fingerprint]);
  }

  async syncAll(): Promise<void> {
    return this.run(await this.local.list());
  }

  private run(fingerprints: string[]): Promise<void> {
    const task = this.queue.then(() => this.syncMany(fingerprints));
    this.queue = task.catch(() => undefined);
    return task;
  }

  private async syncMany(fingerprints: string[]): Promise<void> {
    const remote = this.remote;
    if (!remote) return;

    this.setStatus({ kind: "syncing", lastSynced: this.lastSynced });
    let failed: unknown;
    let failures = 0;
    for (const fingerprint of fingerprints) {
      try {
        const { doc, result } = await syncDocument(fingerprint, this.local, remote);
        clock.observeDoc(doc);
        if (result === "pulled" || result === "merged") this.docListeners.forEach((l) => l(doc));
      } catch (error) {
        failures++;
        failed ??= error;
      }
    }

    // Publish this device's library and read everyone else's. A failure here is a sync failure
    // too (the folder is unreachable), but never blocks the highlight sync above.
    const catalog = this.catalog;
    if (catalog && this.library) {
      try {
        await catalog.write(await this.library());
        const all = await catalog.read();
        if (this.catalog === catalog) this.setShelf(all);
      } catch (error) {
        failures++;
        failed ??= error;
      }
    }

    // The folder may have been changed or removed while we were syncing.
    if (this.remote !== remote) return;
    if (failures > 0 && lostAccess(failed)) {
      // Nothing will work until the reader allows access again, so stop trying and ask.
      this.remote = undefined;
      this.setStatus({ kind: "needs-permission" });
      return;
    }
    if (failures === 0) {
      this.lastSynced = this.now();
      this.setStatus({ kind: "idle", lastSynced: this.lastSynced });
    } else {
      this.setStatus({
        kind: "error",
        message: describeError(failed),
        lastSynced: this.lastSynced,
      });
    }
  }

  private setShelf(shelf: ReadonlyMap<string, CatalogEntry>): void {
    this.shelf = shelf;
    this.shelfListeners.forEach((l) => l());
  }

  private setStatus(status: SyncStatus): void {
    this.status = status;
    this.statusListeners.forEach((l) => l());
  }
}

/** The browser took back its permission to use the folder. */
function lostAccess(error: unknown): boolean {
  const name = (error as { name?: string } | undefined)?.name;
  return name === "NotAllowedError" || name === "SecurityError";
}

function describeError(error: unknown): string {
  const name = (error as { name?: string } | undefined)?.name;
  if (name === "NotFoundError") return "The sync folder can't be found.";
  if (name === "QuotaExceededError") return "The sync folder is full.";
  return "Can't reach the sync folder.";
}
