import type { FolderAdapter } from "./folder";

/**
 * Copies of the PDFs themselves, kept in the sync folder so another device can open a document it
 * never had: highlights and the catalog say a PDF exists, and this is where its bytes come from.
 *
 * A copy is named after the PDF's fingerprint, `pdf.<fingerprint>.glimmark.pdf`, so:
 *  - every device that adds the same PDF agrees on one name, and only the first one uploads it;
 *  - it never starts with `<fingerprint>.`, so the highlight store does not read it as a document,
 *    and never with `library.`, so the catalog skips it too;
 *  - it still contains `.glimmark`, which is what every platform's rules for "Glimmark's own files"
 *    look for.
 * Copies are never rewritten: a fingerprint names exactly one PDF, so a copy that exists is right.
 */

const PREFIX = "pdf.";
const SUFFIX = ".glimmark.pdf";
/** PDF.js fingerprints are hex; anything else is not trusted in a file name. */
const SAFE = /^[A-Za-z0-9_-]{1,128}$/;

/** `pdf.<fingerprint>.glimmark.pdf`, or undefined for a fingerprint that is unsafe in a name. */
export function pdfCopyName(fingerprint: string): string | undefined {
  return SAFE.test(fingerprint) ? `${PREFIX}${fingerprint}${SUFFIX}` : undefined;
}

export function isPdfCopyName(name: string): boolean {
  return fingerprintOfCopy(name) !== undefined;
}

/** The fingerprint a copy name stands for, or undefined when it isn't a copy name. */
export function fingerprintOfCopy(name: string): string | undefined {
  if (!name.startsWith(PREFIX) || !name.endsWith(SUFFIX)) return undefined;
  const fingerprint = name.slice(PREFIX.length, -SUFFIX.length);
  return SAFE.test(fingerprint) ? fingerprint : undefined;
}

/** A folder that can also hold binary files. Hosts that cannot simply never get PDF copies. */
export type BinaryFolder = FolderAdapter &
  Required<Pick<FolderAdapter, "readBytes" | "writeBytes">>;

export function canHoldPdfs(folder: FolderAdapter | undefined): folder is BinaryFolder {
  return (
    !!folder && typeof folder.readBytes === "function" && typeof folder.writeBytes === "function"
  );
}

/** Largest PDF copied into the folder. Bigger ones stay on the device they were added on. */
export const MAX_PDF_COPY_BYTES = 200 * 1024 * 1024;

/** The size limit for copies in this folder: the host's own limit when it is lower. */
export function maxCopyBytes(folder: FolderAdapter): number {
  const host = folder.maxBinaryBytes;
  return typeof host === "number" && host > 0
    ? Math.min(host, MAX_PDF_COPY_BYTES)
    : MAX_PDF_COPY_BYTES;
}

/** Fingerprint → copy name, for every PDF copy in the folder. */
export async function listPdfCopies(folder: FolderAdapter): Promise<Map<string, string>> {
  const copies = new Map<string, string>();
  for (const name of await folder.list()) {
    const fingerprint = fingerprintOfCopy(name);
    if (fingerprint) copies.set(fingerprint, name);
  }
  return copies;
}

export interface UploadResult {
  /** Copy name per fingerprint, for every PDF that has a copy in the folder now. */
  copies: Map<string, string>;
  /** How many were written by this call. */
  uploaded: number;
  /** The first failure, if any copy could not be written. The others were still tried. */
  error?: unknown;
}

export interface UploadOptions {
  /** Called before each upload and once at the end: `done` of `total` missing copies so far. */
  onProgress?(done: number, total: number): void;
  /** Stop between uploads when this turns true (the folder changed, copying was turned off). */
  cancelled?(): boolean;
}

/**
 * Makes sure every PDF in `fingerprints` has a copy in the folder, uploading the missing ones.
 * `bytes` reads a PDF from this device; undefined means it isn't here (skip it).
 */
export async function uploadMissingPdfs(
  folder: BinaryFolder,
  fingerprints: string[],
  bytes: (fingerprint: string) => Promise<Uint8Array | undefined>,
  options: UploadOptions = {},
): Promise<UploadResult> {
  const copies = new Map<string, string>();
  const present = await listPdfCopies(folder);
  const missing: { fingerprint: string; name: string }[] = [];
  for (const fingerprint of new Set(fingerprints)) {
    const name = pdfCopyName(fingerprint);
    if (!name) continue;
    if (present.has(fingerprint)) copies.set(fingerprint, name);
    else missing.push({ fingerprint, name });
  }

  const limit = maxCopyBytes(folder);
  let uploaded = 0;
  let error: unknown;
  for (const [i, { fingerprint, name }] of missing.entries()) {
    if (options.cancelled?.()) break;
    options.onProgress?.(i, missing.length);
    try {
      const data = await bytes(fingerprint);
      if (!data || data.length === 0 || data.length > limit) continue;
      await folder.writeBytes(name, data);
      copies.set(fingerprint, name);
      uploaded++;
    } catch (e) {
      error ??= e;
    }
  }
  options.onProgress?.(missing.length, missing.length);
  return { copies, uploaded, error };
}

/** How long a copy must go unlisted by every device before it is deleted. */
export const ORPHAN_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Copies that no device lists any more, and that have stayed that way for `ORPHAN_GRACE_MS`.
 *
 * A sync service can deliver one device's new copy before its library file, so a copy that is
 * unlisted for a moment is not proof that nobody wants it. `seen` remembers when each unlisted copy
 * was first noticed; it is updated in place (and listed copies are dropped from it).
 */
export function orphanedCopies(
  copies: ReadonlyMap<string, string>,
  listed: ReadonlySet<string>,
  seen: Record<string, number>,
  now: number,
): string[] {
  const due: string[] = [];
  for (const key of Object.keys(seen)) {
    if (!copies.has(key) || listed.has(key)) delete seen[key];
  }
  for (const [fingerprint, name] of copies) {
    if (listed.has(fingerprint)) continue;
    const first = seen[fingerprint] ?? (seen[fingerprint] = now);
    if (now - first >= ORPHAN_GRACE_MS) due.push(name);
  }
  return due;
}
