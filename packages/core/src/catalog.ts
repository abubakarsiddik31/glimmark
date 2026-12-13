import type { FolderAdapter } from "./folder";

/**
 * What one device has in its library, written to the sync folder so the other devices can see it.
 *
 * It is the "shelf" half of multi-device sync: highlights and reading position already travel in
 * each PDF's own files, but a device only knows about a PDF once it has it. The catalog tells a new
 * device which PDFs exist, how far along you are, and (when Glimmark keeps a copy in the folder)
 * which file in the folder to open.
 */
export interface CatalogEntry {
  /** PDF fingerprint, the same id the library uses. */
  fingerprint: string;
  name: string;
  numPages: number;
  /** Last page read, 1-based. */
  page: number;
  /** When it was last opened on the device that wrote this entry. */
  openedAt: number;
  /** Name of a copy of the PDF in the sync folder, when there is one. */
  file?: string;
  /** The reader's labels for the document. Present (maybe empty) whenever `tagsAt` is. */
  tags?: string[];
  /** When the tags last changed, on any device. The newest change wins. */
  tagsAt?: number;
}

const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 40;

/** Tags as read from another device's file: strings only, trimmed, capped. */
function readTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((t): t is string => typeof t === "string")
    .map((t) => t.trim().slice(0, MAX_TAG_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_TAGS);
}

export interface Catalog {
  version: 1;
  deviceId: string;
  /** The library of that device when it last synced. */
  entries: Record<string, CatalogEntry>;
}

/**
 * `library.<deviceId>.glimmark.json`. It ends in the same suffix as the highlight files, so every
 * platform's existing rules for which files Glimmark may touch cover it. A fingerprint is never
 * the word "library", so it can't be taken for a document.
 */
export function catalogFileName(deviceId: string): string {
  return `library.${deviceId}.glimmark.json`;
}

export function isCatalogFile(name: string): boolean {
  return name.startsWith("library.") && name.includes(".glimmark");
}

export function parseCatalog(text: string): Catalog | undefined {
  try {
    const v = JSON.parse(text) as Partial<Catalog> | null;
    if (!v || typeof v !== "object" || v.version !== 1) return undefined;
    if (typeof v.deviceId !== "string" || !v.entries || typeof v.entries !== "object") {
      return undefined;
    }
    const entries: Record<string, CatalogEntry> = {};
    for (const [key, e] of Object.entries(v.entries)) {
      if (
        e &&
        typeof e.fingerprint === "string" &&
        typeof e.name === "string" &&
        typeof e.numPages === "number"
      ) {
        entries[key] = {
          fingerprint: e.fingerprint,
          name: e.name,
          numPages: e.numPages,
          page: typeof e.page === "number" ? e.page : 1,
          openedAt: typeof e.openedAt === "number" ? e.openedAt : 0,
          ...(typeof e.file === "string" ? { file: e.file } : {}),
          ...(typeof e.tagsAt === "number" ? { tags: readTags(e.tags), tagsAt: e.tagsAt } : {}),
        };
      }
    }
    return { version: 1, deviceId: v.deviceId, entries };
  } catch {
    return undefined;
  }
}

/**
 * Every document any device has, one entry each. Where devices disagree the most recently opened
 * entry wins, but a file name is never lost: if only one device knows where the PDF lives in the
 * folder, that is kept. Tags go their own way: the most recently changed tags win, whichever
 * device opened the document last.
 */
export function mergeCatalogs(catalogs: Catalog[]): Map<string, CatalogEntry> {
  const out = new Map<string, CatalogEntry>();
  const newestFirst = [...catalogs]
    .flatMap((c) => Object.values(c.entries))
    .sort(
      (a, b) =>
        b.openedAt - a.openedAt ||
        (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) ||
        (a.file ?? "").localeCompare(b.file ?? ""),
    );
  for (const entry of newestFirst) {
    const seen = out.get(entry.fingerprint);
    if (!seen) {
      out.set(entry.fingerprint, entry);
      continue;
    }
    let merged = seen;
    if (!merged.file && entry.file) merged = { ...merged, file: entry.file };
    if (entry.tagsAt !== undefined && entry.tagsAt > (merged.tagsAt ?? -1)) {
      merged = { ...merged, tags: entry.tags ?? [], tagsAt: entry.tagsAt };
    }
    if (merged !== seen) out.set(entry.fingerprint, merged);
  }
  return out;
}

/**
 * The tags to take from another device's entry: only when they were changed after this device's
 * own (`localAt`, undefined when this device never set any).
 */
export function newerTags(
  localAt: number | undefined,
  remote: CatalogEntry | undefined,
): { tags: string[]; tagsAt: number } | undefined {
  if (remote?.tagsAt === undefined || remote.tagsAt <= (localAt ?? -1)) return undefined;
  return { tags: remote.tags ?? [], tagsAt: remote.tagsAt };
}

/** Reads every device's catalog from the folder, and writes this device's own. */
export class FolderCatalog {
  constructor(
    private readonly folder: FolderAdapter,
    private readonly deviceId: string,
  ) {}

  /** The merged library of every other device. This device's own copy is left out. */
  async read(): Promise<Map<string, CatalogEntry>> {
    const own = catalogFileName(this.deviceId);
    const names = (await this.folder.list()).filter((n) => isCatalogFile(n) && n !== own);
    const catalogs: Catalog[] = [];
    for (const name of names) {
      const text = await this.folder.read(name);
      // Half-synced or unreadable files are skipped; the next sync gets them.
      const catalog = text === undefined ? undefined : parseCatalog(text);
      if (catalog) catalogs.push(catalog);
    }
    return mergeCatalogs(catalogs);
  }

  /** Replace this device's catalog. Skipped when nothing changed, so the sync service isn't kept busy. */
  async write(entries: CatalogEntry[]): Promise<boolean> {
    const name = catalogFileName(this.deviceId);
    const next: Catalog = {
      version: 1,
      deviceId: this.deviceId,
      entries: Object.fromEntries(entries.map((e) => [e.fingerprint, e])),
    };
    const existing = await this.folder.read(name);
    const current = existing === undefined ? undefined : parseCatalog(existing);
    if (current && sameEntries(current.entries, next.entries)) return false;
    await this.folder.write(name, JSON.stringify(next));
    return true;
  }
}

/** Same documents with the same details. Key order does not matter. */
function sameEntries(a: Record<string, CatalogEntry>, b: Record<string, CatalogEntry>): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((k) => {
    const x = a[k];
    const y = b[k];
    return (
      !!x &&
      !!y &&
      x.name === y.name &&
      x.numPages === y.numPages &&
      x.page === y.page &&
      x.openedAt === y.openedAt &&
      x.file === y.file &&
      x.tagsAt === y.tagsAt &&
      (x.tags ?? []).join("\n") === (y.tags ?? []).join("\n")
    );
  });
}
