import {
  canHoldPdfs,
  FolderCatalog,
  FolderRemoteStore,
  isPdfCopyName,
  syncDocument,
  uploadMissingPdfs,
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

/** Where copies of the PDFs come from, for hosts whose folder can hold them. */
export interface PdfCopyOptions {
  /** This device's copy of a PDF, or undefined when it isn't stored here. */
  read(fingerprint: string): Promise<Uint8Array | undefined>;
  /** Read at every sync, so turning the setting off takes effect at once. */
  enabled(): boolean;
}

/**
 * Keeps local highlights and the sync folder in step.
 *
 * Calls are queued one at a time so two syncs never overlap, and every sync is safe to repeat.
 * Documents changed by another device are announced through `onDocUpdated`, so an open reader
 * can pick them up.
 */
export class SyncManager {
  private folder?: FolderAdapter;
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
    /** Copies of the PDFs in the folder, so other devices can open them. */
    private readonly pdfs?: PdfCopyOptions,
  ) {}

  /** `folder` undefined means sync is off, or waiting for the user to grant access again. */
  setFolder(folder: FolderAdapter | undefined, waitingForPermission = false): void {
    this.folder = folder;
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

  /** True when the folder can hold PDF copies, so documents on the shelf can be fetched from it. */
  canFetchPdfs(): boolean {
    return canHoldPdfs(this.folder);
  }

  /**
   * The bytes of a PDF copy another device put in the folder, or undefined when it is not there
   * (yet: Drive may still be downloading it). Only Glimmark's own copy names are read.
   */
  async fetchPdf(file: string): Promise<Uint8Array | undefined> {
    const folder = this.folder;
    if (!canHoldPdfs(folder) || !isPdfCopyName(file)) return undefined;
    return folder.readBytes(file);
  }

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
        const entries = await this.library();
        const { copies, error } = await this.pdfCopies(entries);
        if (error) {
          failures++;
          failed ??= error;
        }
        await catalog.write(
          entries.map((e) => {
            const file = copies.get(e.fingerprint);
            return file ? { ...e, file } : e;
          }),
        );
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

  /**
   * Which of this device's PDFs have a copy in the folder, uploading the missing ones first when
   * copying is on. A copy that fails to upload is reported, and the others still go.
   */
  private async pdfCopies(
    entries: CatalogEntry[],
  ): Promise<{ copies: Map<string, string>; error?: unknown }> {
    const folder = this.folder;
    const pdfs = this.pdfs;
    if (!canHoldPdfs(folder) || !pdfs) return { copies: new Map() };
    // With copying off nothing new is uploaded, but copies already there are still listed.
    const on = pdfs.enabled();
    return uploadMissingPdfs(
      folder,
      entries.map((e) => e.fingerprint),
      (fingerprint) => (on ? pdfs.read(fingerprint) : Promise.resolve(undefined)),
    );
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
