import {
  canHoldPdfs,
  FolderCatalog,
  FolderRemoteStore,
  isPdfCopyName,
  listPdfCopies,
  orphanedCopies,
  pdfCopyName,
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
  /**
   * Where to remember when each copy nobody lists was first noticed, so a copy is deleted only
   * after a grace period (see `orphanedCopies`). Kept in memory when left out.
   */
  orphans?: { load(): Record<string, number>; save(seen: Record<string, number>): void };
}

/** Copies of this device's PDFs in the folder: what is there, and what is being uploaded. */
export interface UploadState {
  /** Fingerprints of this device's PDFs that have a copy in the folder. */
  copied: ReadonlySet<string>;
  /** False until the folder has been looked at, so `copied` means nothing yet. */
  checked: boolean;
  /** Uploads under way: `done` of `total`. Undefined when none are running. */
  progress?: { done: number; total: number };
  /** Why the last round of uploads did not finish, if it didn't. */
  error?: string;
}

const NO_UPLOADS: UploadState = { copied: new Set(), checked: false };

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
  private uploads: UploadState = NO_UPLOADS;
  private readonly uploadListeners = new Set<Listener>();
  private uploadTask?: Promise<void>;
  private uploadAgain = false;
  private orphanMemory: Record<string, number> = {};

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
    if (this.uploads !== NO_UPLOADS) this.setUploads(NO_UPLOADS);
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

  /** Copies in the folder and uploads under way, for the library. */
  getUploads = (): UploadState => this.uploads;

  subscribeUploads = (listener: Listener): (() => void) => {
    this.uploadListeners.add(listener);
    return () => this.uploadListeners.delete(listener);
  };

  /** Resolves once uploads started so far have finished (tests, and a clean shutdown). */
  async whenUploadsDone(): Promise<void> {
    while (this.uploadTask) await this.uploadTask;
  }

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
        // Only what is already there: uploads run on their own, so they never hold up a sync.
        const folder = this.folder;
        const copies = canHoldPdfs(folder)
          ? await listPdfCopies(folder)
          : new Map<string, string>();
        await catalog.write(
          entries.map((e) => {
            const file = copies.get(e.fingerprint);
            return file ? { ...e, file } : e;
          }),
        );
        const all = await catalog.read();
        if (this.catalog === catalog) {
          this.setShelf(all);
          const own = new Set(entries.map((e) => e.fingerprint));
          if (canHoldPdfs(folder)) {
            this.setUploads({
              ...this.uploads,
              checked: true,
              copied: new Set([...copies.keys()].filter((fp) => own.has(fp))),
            });
          }
          await this.removeOrphans(copies, new Set([...own, ...all.keys()]));
          if (entries.some((e) => !copies.has(e.fingerprint) && pdfCopyName(e.fingerprint))) {
            this.startUploads();
          }
        }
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
   * Uploads copies of this device's PDFs that the folder doesn't have, one round at a time, apart
   * from the sync queue. A round that uploads anything republishes the catalog, so other devices
   * learn the copy is there. A call while a round runs asks for one more round after it.
   */
  private startUploads(): void {
    if (this.uploadTask) {
      this.uploadAgain = true;
      return;
    }
    const task = (async () => {
      do {
        this.uploadAgain = false;
        const folder = this.folder;
        const pdfs = this.pdfs;
        const library = this.library;
        if (!canHoldPdfs(folder) || !pdfs || !library || !pdfs.enabled()) break;
        try {
          const entries = await library();
          const stillHere = () => this.folder === folder && pdfs.enabled();
          const result = await uploadMissingPdfs(
            folder,
            entries.map((e) => e.fingerprint),
            (fp) => pdfs.read(fp),
            {
              cancelled: () => !stillHere(),
              onProgress: (done, total) => {
                if (stillHere() && total > 0) {
                  this.setUploads({ ...this.uploads, progress: { done, total } });
                }
              },
            },
          );
          if (this.folder !== folder) break;
          this.setUploads({
            checked: true,
            copied: new Set([...this.uploads.copied, ...result.copies.keys()]),
            error: result.error ? describeError(result.error) : undefined,
          });
          if (result.uploaded > 0) await this.run([]).catch(() => undefined);
        } catch (error) {
          if (this.folder !== folder) break;
          this.setUploads({ ...this.uploads, progress: undefined, error: describeError(error) });
        }
      } while (this.uploadAgain);
    })();
    this.uploadTask = task;
    void task.finally(() => {
      if (this.uploadTask === task) this.uploadTask = undefined;
    });
  }

  /** Deletes copies no device has listed for the grace period. Failures wait for the next sync. */
  private async removeOrphans(
    copies: ReadonlyMap<string, string>,
    listed: ReadonlySet<string>,
  ): Promise<void> {
    const folder = this.folder;
    if (!folder?.remove || copies.size === 0) return;
    const store = this.pdfs?.orphans;
    const seen = store ? store.load() : this.orphanMemory;
    const due = orphanedCopies(copies, listed, seen, this.now());
    for (const name of due) {
      try {
        await folder.remove(name);
      } catch {
        /* the next sync tries again */
      }
    }
    if (store) store.save(seen);
  }

  private setShelf(shelf: ReadonlyMap<string, CatalogEntry>): void {
    this.shelf = shelf;
    this.shelfListeners.forEach((l) => l());
  }

  private setUploads(uploads: UploadState): void {
    this.uploads = uploads;
    this.uploadListeners.forEach((l) => l());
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
