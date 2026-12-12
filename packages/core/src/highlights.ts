import type {
  Annotation,
  AnnotationKind,
  GlimmarkDoc,
  HighlightColor,
  Point,
  ReadingPosition,
  Rect,
} from "./types";
import { unrotateRect, type Rotation } from "./view";

export const HIGHLIGHT_COLORS: readonly HighlightColor[] = [
  "yellow",
  "green",
  "blue",
  "pink",
  "orange",
];

/** Anything shaped like a DOMRect, so this module needs no DOM. */
export interface BoxLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Convert on-screen selection rectangles into page-relative rectangles (0..1).
 * Tiny slivers are dropped and rectangles on the same text line are merged, so a selection
 * produces one rect per line instead of one per text run.
 *
 * `rotation` is how the page is shown on screen. Text runs are measured as displayed, so on a page
 * turned 90 or 270 degrees a line runs top to bottom. The rectangles are turned back to the page's
 * own orientation first, where lines are horizontal again, and merged there. The result is always
 * in the page's own orientation, so the same words give the same highlight at every rotation.
 */
export function normalizeRects(client: BoxLike[], page: BoxLike, rotation: Rotation = 0): Rect[] {
  if (page.width <= 0 || page.height <= 0) return [];

  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const rects = client
    .map((r) => {
      const x = clamp((r.left - page.left) / page.width);
      const y = clamp((r.top - page.top) / page.height);
      const right = clamp((r.left + r.width - page.left) / page.width);
      const bottom = clamp((r.top + r.height - page.top) / page.height);
      return unrotateRect({ x, y, w: right - x, h: bottom - y }, rotation);
    })
    .filter((r) => r.w > 0.002 && r.h > 0.002)
    .sort((a, b) => a.y - b.y);

  // Group into text lines first (runs on a line differ by a hair vertically), then merge each line left to right.
  const groups: Rect[][] = [];
  for (const r of rects) {
    const group = groups.find((g) => sameLine(g[0]!, r));
    if (group) group.push(r);
    else groups.push([r]);
  }

  const lines: Rect[] = [];
  for (const group of groups) {
    group.sort((a, b) => a.x - b.x);
    let current = group[0]!;
    for (const r of group.slice(1)) {
      if (r.x <= current.x + current.w + 0.02) current = union(current, r);
      else {
        lines.push(current);
        current = r;
      }
    }
    lines.push(current);
  }
  return lines;
}

function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    w: Math.max(a.x + a.w, b.x + b.w) - x,
    h: Math.max(a.y + a.h, b.y + b.h) - y,
  };
}

function sameLine(a: Rect, b: Rect): boolean {
  const overlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return overlap > 0.5 * Math.min(a.h, b.h);
}

export interface NewAnnotation {
  id: string;
  page: number;
  rects: Rect[];
  quote: string;
  color: string;
  kind?: AnnotationKind;
  paths?: Point[][];
  strokeWidth?: number;
  text?: string;
  fontSize?: number;
  prefix?: string;
  suffix?: string;
  note?: string;
  tags?: string[];
}

function replace(doc: GlimmarkDoc, annotation: Annotation): GlimmarkDoc {
  return { ...doc, annotations: { ...doc.annotations, [annotation.id]: annotation } };
}

export function addAnnotation(
  doc: GlimmarkDoc,
  input: NewAnnotation,
  deviceId: string,
  now: number,
): GlimmarkDoc {
  return replace(doc, {
    kind: "highlight",
    tags: [],
    ...input,
    createdAt: now,
    updatedAt: now,
    deviceId,
  });
}

export type AnnotationPatch = Partial<
  Pick<Annotation, "color" | "note" | "tags" | "kind" | "rects" | "text" | "quote" | "fontSize">
>;

/** Edit an annotation. Stamps it with this device and time so the edit wins the next merge. */
export function updateAnnotation(
  doc: GlimmarkDoc,
  id: string,
  patch: AnnotationPatch,
  deviceId: string,
  now: number,
): GlimmarkDoc {
  const existing = doc.annotations[id];
  if (!existing || existing.deleted) return doc;
  return replace(doc, { ...existing, ...patch, updatedAt: now, deviceId });
}

/** Soft delete. The tombstone is what lets the delete propagate to other devices. */
export function removeAnnotation(
  doc: GlimmarkDoc,
  id: string,
  deviceId: string,
  now: number,
): GlimmarkDoc {
  const existing = doc.annotations[id];
  if (!existing || existing.deleted) return doc;
  return replace(doc, { ...existing, deleted: true, updatedAt: now, deviceId });
}

/** Undo a delete by writing a newer, non-deleted copy. */
export function restoreAnnotation(
  doc: GlimmarkDoc,
  id: string,
  deviceId: string,
  now: number,
): GlimmarkDoc {
  const existing = doc.annotations[id];
  if (!existing?.deleted) return doc;
  const { deleted: _deleted, ...rest } = existing;
  return replace(doc, { ...rest, updatedAt: now, deviceId });
}

/**
 * Live annotations in reading order, from a document's `annotations` map. Taking the map rather
 * than the whole document lets callers memoize on it, so saving a new reading position (which
 * leaves the map untouched) doesn't rebuild the list.
 */
export function liveAnnotations(annotations: GlimmarkDoc["annotations"]): Annotation[] {
  return Object.values(annotations)
    .filter((a) => !a.deleted)
    .sort((a, b) => a.page - b.page || (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0));
}

/** Live annotations in reading order. */
export function activeAnnotations(doc: GlimmarkDoc): Annotation[] {
  return liveAnnotations(doc.annotations);
}

export function annotationsOnPage(doc: GlimmarkDoc, page: number): Annotation[] {
  return activeAnnotations(doc).filter((a) => a.page === page);
}

export function setReadingPosition(
  doc: GlimmarkDoc,
  position: Pick<ReadingPosition, "page" | "offset">,
  deviceId: string,
  now: number,
): GlimmarkDoc {
  return { ...doc, readingPosition: { ...position, updatedAt: now, deviceId } };
}

/** Highlights as Markdown, grouped by page. Used for export and "copy all". */
export function highlightsToMarkdown(doc: GlimmarkDoc): string {
  const lines = [`# ${doc.title ?? "Highlights"}`, ""];
  for (const a of activeAnnotations(doc).filter((x) => x.quote.trim())) {
    lines.push(`> ${a.quote.replace(/\s+/g, " ").trim()}`, `> — p. ${a.page}`);
    if (a.note) lines.push("", a.note);
    lines.push("");
  }
  return lines.join("\n").trimEnd() + "\n";
}
