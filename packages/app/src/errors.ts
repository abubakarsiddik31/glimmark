import type { PdfLoadErrorKind } from "@glimmark/viewer";

/** True for the browser's "no space left" failures, however the engine words them. */
export function isQuotaError(error: unknown): boolean {
  const e = error as { name?: string; code?: number; message?: string } | undefined;
  return (
    e?.name === "QuotaExceededError" ||
    e?.code === 22 ||
    e?.code === 1014 ||
    /quota|no space|disk full/i.test(e?.message ?? "")
  );
}

export const OUT_OF_SPACE =
  "This device is out of storage space. Remove documents you no longer read, or free up space, then try again.";

/** What the reader sees when a PDF can't be opened, and what to do about it. */
export function describeLoadError(kind: PdfLoadErrorKind, name: string): string {
  switch (kind) {
    case "password":
      return `“${name}” is password protected.`;
    case "wrong-password":
      return "That password didn't work. Check it and try again.";
    case "invalid":
      return `“${name}” isn't a PDF, so Glimmark can't open it.`;
    case "damaged":
      return `“${name}” looks damaged or incomplete. Try downloading or exporting it again.`;
    case "unknown":
      return `Couldn't open “${name}”. Try again, or reload the page if it keeps happening.`;
  }
}

/** A failure while keeping a document on this device. */
export function describeStorageError(error: unknown, name: string): string {
  if (isQuotaError(error)) return OUT_OF_SPACE;
  return `Couldn't save “${name}” on this device. Reload the page and try again.`;
}

/**
 * Throws a quota error up front when a file clearly won't fit, so the reader is told before
 * anything is half-written. Browsers that can't report usage are given the benefit of the doubt.
 */
export async function ensureRoom(
  bytes: number,
  estimate: () => Promise<{ quota?: number; usage?: number }> = () =>
    navigator.storage?.estimate?.() ?? Promise.resolve({}),
): Promise<void> {
  try {
    const { quota, usage } = await estimate();
    if (quota !== undefined && usage !== undefined && quota - usage < bytes * 1.1 + 1_000_000) {
      throw new DOMException("Not enough space", "QuotaExceededError");
    }
  } catch (e) {
    if (isQuotaError(e)) throw e;
  }
}
