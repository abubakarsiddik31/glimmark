import { mergeDocs } from "./merge";
import type { RemoteStore } from "./sync";
import type { GlimmarkDoc } from "./types";

/**
 * A folder of text files. This is the only thing Glimmark needs from storage, so any place that
 * looks like a folder works: a Google Drive for desktop folder on Windows, a Drive folder picked
 * through Android's file picker, a Dropbox or Syncthing folder, a USB stick.
 */
export interface FolderAdapter {
  /** Names of the files in the folder (not subfolders). */
  list(): Promise<string[]>;
  /** File contents, or undefined if the file does not exist. */
  read(name: string): Promise<string | undefined>;
  /** Create or replace a file. */
  write(name: string, content: string): Promise<void>;
  /**
   * Optional: binary files, for copies of the PDFs themselves (see `pdfCopies.ts`). A host that
   * leaves these out still syncs highlights; other devices just can't fetch the PDF from it.
   */
  readBytes?(name: string): Promise<Uint8Array | undefined>;
  writeBytes?(name: string, data: Uint8Array): Promise<void>;
  /** Optional: the largest binary file this host can move comfortably (memory, bridge limits). */
  maxBinaryBytes?: number;
  /** Optional: delete a file. Only ever used for PDF copies nobody lists any more. */
  remove?(name: string): Promise<void>;
}

const SUFFIX = ".glimmark.json";

/** `<fingerprint>.<deviceId>.glimmark.json` */
export function docFileName(fingerprint: string, deviceId: string): string {
  return `${fingerprint}.${deviceId}${SUFFIX}`;
}

/** Parse and sanity-check a file's contents. Returns undefined for anything unusable. */
export function parseDoc(text: string): GlimmarkDoc | undefined {
  try {
    const v = JSON.parse(text) as Partial<GlimmarkDoc> | null;
    if (!v || typeof v !== "object") return undefined;
    if (v.version !== 1 || typeof v.fingerprint !== "string") return undefined;
    if (!v.annotations || typeof v.annotations !== "object") return undefined;
    return { ...v, bookmarks: v.bookmarks ?? {} } as GlimmarkDoc;
  } catch {
    return undefined;
  }
}

/**
 * Stores annotations as one file per device per PDF.
 *
 * File-sync services (Google Drive, Dropbox, ...) make "conflicted copy" files when two devices
 * write the same file. Giving every device its own file means each file has exactly one writer, so
 * that never happens. Reading merges every device's file, which is safe because merging is
 * commutative, associative and idempotent.
 */
export class FolderRemoteStore implements RemoteStore {
  constructor(
    private readonly folder: FolderAdapter,
    private readonly deviceId: string,
  ) {}

  async get(fingerprint: string): Promise<GlimmarkDoc | undefined> {
    const prefix = `${fingerprint}.`;
    const names = (await this.folder.list()).filter(
      (n) => n.startsWith(prefix) && n.includes(".glimmark"),
    );
    let merged: GlimmarkDoc | undefined;
    for (const name of names) {
      const text = await this.folder.read(name);
      // A file can be half-synced or unreadable; skip it, the next sync will pick it up.
      const doc = text === undefined ? undefined : parseDoc(text);
      if (!doc || doc.fingerprint !== fingerprint) continue;
      merged = merged ? mergeDocs(merged, doc) : doc;
    }
    return merged;
  }

  async put(doc: GlimmarkDoc): Promise<void> {
    await this.folder.write(docFileName(doc.fingerprint, this.deviceId), JSON.stringify(doc));
  }
}
