import type { GlimmarkDoc } from "@glimmark/core";
import type { OcrWord } from "@glimmark/viewer";
import { openDB, type DBSchema, type IDBPDatabase } from "idb";

/** What the library screen needs about a PDF, without loading the PDF itself. */
export interface LibraryEntry {
  /** PDF fingerprint. */
  id: string;
  name: string;
  numPages: number;
  /** Last page read, 1-based. */
  page: number;
  /** How far down that page the reader was, 0..1. Absent in entries saved by older versions. */
  offset?: number;
  openedAt: number;
  /** The reader's own labels for sorting the library, e.g. "work". Synced with the catalog. */
  tags?: string[];
  /** When the tags last changed, here or on a device they were synced from. */
  tagsAt?: number;
}

/**
 * Text recognized from one scanned page. It is derived from the PDF, so it stays on this device
 * and is never synced through the folder.
 */
export interface OcrRecord {
  /** 1-based page number. */
  page: number;
  words: OcrWord[];
  /** Language the page was recognized in, e.g. `eng`. */
  lang: string;
  /** Engine that produced it, e.g. `tesseract-7`. */
  engine: string;
  at: number;
}

interface Schema extends DBSchema {
  library: { key: string; value: LibraryEntry };
  blobs: { key: string; value: Uint8Array };
  docs: { key: string; value: GlimmarkDoc };
  meta: { key: string; value: string };
  /** Keyed `<fingerprint>:<page>`. */
  ocr: { key: string; value: OcrRecord };
  /** Cover image of each document (its first page), keyed by fingerprint. */
  thumbs: { key: string; value: Blob };
}

/** Everything the app keeps on this device. Wrapped so tests and other hosts can swap it. */
export interface Storage {
  deviceId(): Promise<string>;
  listLibrary(): Promise<LibraryEntry[]>;
  putEntry(entry: LibraryEntry): Promise<void>;
  removeEntry(id: string): Promise<void>;
  getPdf(id: string): Promise<Uint8Array | undefined>;
  putPdf(id: string, data: Uint8Array): Promise<void>;
  getDoc(fingerprint: string): Promise<GlimmarkDoc | undefined>;
  listDocs(): Promise<string[]>;
  /** How many highlights (including underlines and strikethroughs) each document has. */
  countHighlights(): Promise<Map<string, number>>;
  getThumb(id: string): Promise<Blob | undefined>;
  putThumb(id: string, image: Blob): Promise<void>;
  putDoc(doc: GlimmarkDoc): Promise<void>;
  /** Every page of this PDF recognized so far, by page number. */
  getOcrPages(fingerprint: string): Promise<Map<number, OcrRecord>>;
  putOcrPage(fingerprint: string, record: OcrRecord): Promise<void>;
  clearOcr(fingerprint: string): Promise<void>;
}

const ocrKey = (fingerprint: string, page: number) => `${fingerprint}:${page}`;
/** Every key of one document: `<fingerprint>:` followed by anything. */
const ocrRange = (fingerprint: string) => IDBKeyRange.bound(`${fingerprint}:`, `${fingerprint}:￿`);

class IdbStorage implements Storage {
  constructor(private readonly db: IDBPDatabase<Schema>) {}

  async deviceId() {
    const existing = await this.db.get("meta", "deviceId");
    if (existing) return existing;
    const id = crypto.randomUUID().slice(0, 8);
    await this.db.put("meta", id, "deviceId");
    return id;
  }
  listLibrary() {
    return this.db.getAll("library");
  }
  async putEntry(entry: LibraryEntry) {
    await this.db.put("library", entry);
  }
  async removeEntry(id: string) {
    const tx = this.db.transaction(["library", "blobs", "ocr", "thumbs"], "readwrite");
    await Promise.all([
      tx.objectStore("library").delete(id),
      tx.objectStore("blobs").delete(id),
      tx.objectStore("ocr").delete(ocrRange(id)),
      tx.objectStore("thumbs").delete(id),
    ]);
    await tx.done;
    // Highlights are kept on purpose: re-adding the same PDF brings them back. Recognized text is
    // large and can be rebuilt from the PDF, so it goes with the file.
  }
  getPdf(id: string) {
    return this.db.get("blobs", id);
  }
  async putPdf(id: string, data: Uint8Array) {
    await this.db.put("blobs", data, id);
  }
  getDoc(fingerprint: string) {
    return this.db.get("docs", fingerprint);
  }
  async listDocs() {
    return (await this.db.getAllKeys("docs")) as string[];
  }
  async countHighlights() {
    const counts = new Map<string, number>();
    let cursor = await this.db.transaction("docs").store.openCursor();
    while (cursor) {
      const live = Object.values(cursor.value.annotations).filter(
        (a) =>
          !a.deleted && (a.kind === "highlight" || a.kind === "underline" || a.kind === "strike"),
      ).length;
      counts.set(cursor.key, live);
      cursor = await cursor.continue();
    }
    return counts;
  }
  getThumb(id: string) {
    return this.db.get("thumbs", id);
  }
  async putThumb(id: string, image: Blob) {
    await this.db.put("thumbs", image, id);
  }
  async putDoc(doc: GlimmarkDoc) {
    await this.db.put("docs", doc, doc.fingerprint);
  }
  async getOcrPages(fingerprint: string) {
    const records = await this.db.getAll("ocr", ocrRange(fingerprint));
    return new Map(records.map((r) => [r.page, r]));
  }
  async putOcrPage(fingerprint: string, record: OcrRecord) {
    await this.db.put("ocr", record, ocrKey(fingerprint, record.page));
  }
  async clearOcr(fingerprint: string) {
    await this.db.delete("ocr", ocrRange(fingerprint));
  }
}

let instance: Promise<Storage> | undefined;

export function openStorage(): Promise<Storage> {
  instance ??= openDB<Schema>("glimmark", 3, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore("library", { keyPath: "id" });
        db.createObjectStore("blobs");
        db.createObjectStore("docs");
        db.createObjectStore("meta");
      }
      if (oldVersion < 2) db.createObjectStore("ocr");
      if (oldVersion < 3) db.createObjectStore("thumbs");
    },
    // Another tab running a newer version needs this connection out of the way to upgrade.
    blocking() {
      location.reload();
    },
  })
    .then((db) => new IdbStorage(db))
    .catch((error: unknown) => {
      // Forget the failure so "Try again" really tries again.
      instance = undefined;
      throw error;
    });
  return instance;
}
