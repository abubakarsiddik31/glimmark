import { SafError } from "./errors";

export const PDF_MIME = "application/pdf";

/** Characters that cannot be in a file name on any provider we meet. */
const BAD_NAME_CHARS = /[\\/:*?"<>|]/g;

function hasControlChar(text: string): boolean {
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) < 32) return true;
  return false;
}

/** True for names that look like a PDF. */
export function isPdfName(name: string): boolean {
  return /\.pdf$/i.test(name.trim());
}

/**
 * A usable file name for a PDF handed over by another app. Some senders (mail attachments,
 * downloads) give no extension at all, and the shared app tells PDFs apart from other files by it.
 */
export function ensurePdfName(name: string | undefined, fallback = "Document"): string {
  // Control characters (tabs, newlines) become spaces like the other bad characters.
  const printable = [...(name ?? "")].map((c) => (c.charCodeAt(0) < 32 ? " " : c)).join("");
  const clean = printable.replace(BAD_NAME_CHARS, " ").replace(/\s+/g, " ").trim();
  const base = clean || fallback;
  return isPdfName(base) ? base : `${base}.pdf`;
}

/** Longest file name Android's providers reliably accept. */
const MAX_NAME = 200;

/**
 * Names written into the sync folder come from Glimmark (`<fingerprint>.<deviceId>.glimmark.json`),
 * so anything else is a bug. Refuse it before it reaches a provider, which might read a slash as a
 * path or silently rename the file, leaving a duplicate on every write.
 */
export function assertFolderFileName(name: string): void {
  const bad =
    !name ||
    name.length > MAX_NAME ||
    name.startsWith(".") ||
    /[\\/]/.test(name) ||
    hasControlChar(name);
  if (bad) {
    throw new SafError("INVALID_NAME", `"${name}" is not a valid file name for the sync folder.`);
  }
}

/** Best-effort display name for a tree URI when the provider did not give one. */
export function folderNameFromUri(uri: string, fallback = "Sync folder"): string {
  const tree = /\/tree\/([^/?#]+)/.exec(uri)?.[1];
  if (!tree) return fallback;
  let id: string;
  try {
    id = decodeURIComponent(tree);
  } catch {
    return fallback;
  }
  // Drive's ids are opaque ("acc=1;doc=encoded=..."); local ones read "primary:Documents/Glimmark".
  if (/[;=]/.test(id)) return fallback;
  const last = id.split(/[/:]/).filter(Boolean).pop();
  return last && last.length <= 60 ? last : fallback;
}
