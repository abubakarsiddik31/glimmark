import type { GlimmarkDoc, ReadingPosition } from "./types";

interface Versioned {
  updatedAt: number;
  deviceId: string;
}

/** True if `a` should win over `b`. Total order: newer time first, then deviceId as a tie-break. */
function wins(a: Versioned, b: Versioned): boolean {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt;
  return a.deviceId >= b.deviceId;
}

function mergeRecords<T extends Versioned>(
  a: Record<string, T>,
  b: Record<string, T>,
): Record<string, T> {
  const out: Record<string, T> = { ...a };
  for (const [id, incoming] of Object.entries(b)) {
    const existing = out[id];
    out[id] = existing === undefined || !wins(existing, incoming) ? incoming : existing;
  }
  return out;
}

function mergePosition(
  a: ReadingPosition | undefined,
  b: ReadingPosition | undefined,
): ReadingPosition | undefined {
  if (!a) return b;
  if (!b) return a;
  return wins(a, b) ? a : b;
}

/**
 * Merge two versions of the same document.
 *
 * Per-record last-writer-wins on (updatedAt, deviceId). The result is independent of argument order
 * (commutative), grouping (associative) and repetition (idempotent), so devices can sync in any
 * order, any number of times, and always converge.
 */
export function mergeDocs(a: GlimmarkDoc, b: GlimmarkDoc): GlimmarkDoc {
  if (a.fingerprint !== b.fingerprint) {
    throw new Error(
      `Cannot merge documents with different fingerprints: ${a.fingerprint} vs ${b.fingerprint}`,
    );
  }
  const position = mergePosition(a.readingPosition, b.readingPosition);
  return {
    version: 1,
    fingerprint: a.fingerprint,
    title: a.title ?? b.title,
    annotations: mergeRecords(a.annotations, b.annotations),
    bookmarks: mergeRecords(a.bookmarks, b.bookmarks),
    ...(position ? { readingPosition: position } : {}),
  };
}

/** Drop tombstones older than `maxAgeMs`. Only call when every device has had time to sync. */
export function pruneTombstones(doc: GlimmarkDoc, now: number, maxAgeMs: number): GlimmarkDoc {
  const keep = <T extends Versioned & { deleted?: boolean }>(r: Record<string, T>) =>
    Object.fromEntries(
      Object.entries(r).filter(([, v]) => !(v.deleted && now - v.updatedAt > maxAgeMs)),
    );
  return { ...doc, annotations: keep(doc.annotations), bookmarks: keep(doc.bookmarks) };
}

export function emptyDoc(fingerprint: string, title?: string): GlimmarkDoc {
  return { version: 1, fingerprint, ...(title ? { title } : {}), annotations: {}, bookmarks: {} };
}

/** Structural equality used to decide whether a push is needed. Key order independent. */
export function docsEqual(a: GlimmarkDoc, b: GlimmarkDoc): boolean {
  return stableStringify(a) === stableStringify(b);
}

function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v as Record<string, unknown>).sort(([x], [y]) => (x < y ? -1 : 1)),
        )
      : v,
  );
}
