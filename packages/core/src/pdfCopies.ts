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
  return (
    name.startsWith(PREFIX) &&
    name.endsWith(SUFFIX) &&
    SAFE.test(name.slice(PREFIX.length, -SUFFIX.length))
  );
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

export interface UploadResult {
  /** Copy name per fingerprint, for every PDF that has a copy in the folder now. */
  copies: Map<string, string>;
  /** How many were written by this call. */
  uploaded: number;
  /** The first failure, if any copy could not be written. The others were still tried. */
  error?: unknown;
}

/**
 * Makes sure every PDF in `fingerprints` has a copy in the folder, uploading the missing ones.
 * `bytes` reads a PDF from this device; undefined means it isn't here (skip it).
 */
export async function uploadMissingPdfs(
  folder: BinaryFolder,
  fingerprints: string[],
  bytes: (fingerprint: string) => Promise<Uint8Array | undefined>,
): Promise<UploadResult> {
  const present = new Set((await folder.list()).filter(isPdfCopyName));
  const copies = new Map<string, string>();
  let uploaded = 0;
  let error: unknown;
  for (const fingerprint of fingerprints) {
    const name = pdfCopyName(fingerprint);
    if (!name) continue;
    if (present.has(name)) {
      copies.set(fingerprint, name);
      continue;
    }
    try {
      const data = await bytes(fingerprint);
      if (!data || data.length === 0 || data.length > MAX_PDF_COPY_BYTES) continue;
      await folder.writeBytes(name, data);
      present.add(name);
      copies.set(fingerprint, name);
      uploaded++;
    } catch (e) {
      error ??= e;
    }
  }
  return { copies, uploaded, error };
}
