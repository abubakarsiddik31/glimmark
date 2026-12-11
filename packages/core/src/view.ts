import type { Rect } from "./types";

/** Clockwise rotation of the page as the reader sees it. */
export type Rotation = 0 | 90 | 180 | 270;

export function normalizeRotation(degrees: number): Rotation {
  return ((((Math.round(degrees / 90) * 90) % 360) + 360) % 360) as Rotation;
}

/**
 * Map a rectangle stored in the page's own orientation (0..1) to where it appears when the page is
 * shown rotated clockwise by `rotation`. Highlights are always stored unrotated, so they stay
 * correct however the page is turned.
 */
export function rotateRect(r: Rect, rotation: Rotation): Rect {
  switch (rotation) {
    case 90:
      return { x: 1 - (r.y + r.h), y: r.x, w: r.h, h: r.w };
    case 180:
      return { x: 1 - (r.x + r.w), y: 1 - (r.y + r.h), w: r.w, h: r.h };
    case 270:
      return { x: r.y, y: 1 - (r.x + r.w), w: r.h, h: r.w };
    default:
      return r;
  }
}

/** Inverse of `rotateRect`: from what is on screen back to the page's own orientation. */
export function unrotateRect(r: Rect, rotation: Rotation): Rect {
  return rotateRect(r, normalizeRotation(360 - rotation));
}

/**
 * Start positions of every non-overlapping occurrence of `query` in `text`.
 * Case-insensitive unless `matchCase` is set. An empty query matches nothing.
 */
export function findAll(text: string, query: string, matchCase = false): number[] {
  if (!query) return [];
  const haystack = matchCase ? text : text.toLowerCase();
  const needle = matchCase ? query : query.toLowerCase();
  const found: number[] = [];
  for (
    let at = haystack.indexOf(needle);
    at !== -1;
    at = haystack.indexOf(needle, at + needle.length)
  ) {
    found.push(at);
  }
  return found;
}

/** Zoom levels offered by the zoom buttons and menu, as scale factors (1 = 100 %). */
export const ZOOM_STEPS = [
  0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5,
] as const;

/** The next zoom step above (`direction` 1) or below (-1) `scale`. */
export function stepZoom(scale: number, direction: 1 | -1): number {
  const eps = 0.005;
  if (direction === 1) return ZOOM_STEPS.find((s) => s > scale + eps) ?? ZOOM_STEPS.at(-1)!;
  return [...ZOOM_STEPS].reverse().find((s) => s < scale - eps) ?? ZOOM_STEPS[0];
}
