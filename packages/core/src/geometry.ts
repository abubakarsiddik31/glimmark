import { HIGHLIGHT_COLORS } from "./highlights";
import type { Annotation, Point, Rect } from "./types";
import { normalizeRotation, type Rotation } from "./view";

/** CSS for an annotation color: a marker name becomes its theme variable, a hex stays as is. */
export function colorToCss(color: string): string {
  return (HIGHLIGHT_COLORS as readonly string[]).includes(color) ? `var(--hl-${color})` : color;
}

/** Where a point on the page (page orientation) appears when the page is shown rotated clockwise. */
export function rotatePoint(p: Point, rotation: Rotation): Point {
  switch (rotation) {
    case 90:
      return { x: 1 - p.y, y: p.x };
    case 180:
      return { x: 1 - p.x, y: 1 - p.y };
    case 270:
      return { x: p.y, y: 1 - p.x };
    default:
      return p;
  }
}

export function unrotatePoint(p: Point, rotation: Rotation): Point {
  return rotatePoint(p, normalizeRotation(360 - rotation));
}

/** Distance from `p` to the segment `a`–`b`, with y scaled by `aspect` (page height / width). */
export function distanceToSegment(p: Point, a: Point, b: Point, aspect = 1): number {
  const px = p.x,
    py = p.y * aspect;
  const ax = a.x,
    ay = a.y * aspect;
  const bx = b.x,
    by = b.y * aspect;
  const dx = bx - ax,
    dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Ramer–Douglas–Peucker: drop points that barely change the shape of a stroke. */
export function simplifyPath(points: Point[], epsilon: number, aspect = 1): Point[] {
  if (points.length < 3) return points;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  let worst = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = distanceToSegment(points[i]!, first, last, aspect);
    if (d > worst) {
      worst = d;
      index = i;
    }
  }
  if (worst <= epsilon) return [first, last];
  const left = simplifyPath(points.slice(0, index + 1), epsilon, aspect);
  const right = simplifyPath(points.slice(index), epsilon, aspect);
  return [...left.slice(0, -1), ...right];
}

export function boundsOf(points: Point[], pad = 0): Rect {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.max(0, Math.min(...xs) - pad);
  const y = Math.max(0, Math.min(...ys) - pad);
  return {
    x,
    y,
    w: Math.min(1, Math.max(...xs) + pad) - x,
    h: Math.min(1, Math.max(...ys) + pad) - y,
  };
}

/**
 * True when `p` (page orientation) is on `a`, give or take `tolerance` (a fraction of the page width).
 * `aspect` is page height divided by page width.
 */
export function hitTestAnnotation(a: Annotation, p: Point, tolerance: number, aspect = 1): boolean {
  if (a.deleted) return false;
  if (a.kind === "ink") {
    const reach = tolerance + (a.strokeWidth ?? 0) / 2;
    return (a.paths ?? []).some((path) =>
      path.length === 1
        ? Math.hypot(p.x - path[0]!.x, (p.y - path[0]!.y) * aspect) <= reach
        : path.some((pt, i) => i > 0 && distanceToSegment(p, path[i - 1]!, pt, aspect) <= reach),
    );
  }
  const tx = tolerance;
  const ty = tolerance / aspect;
  return a.rects.some(
    (r) => p.x >= r.x - tx && p.x <= r.x + r.w + tx && p.y >= r.y - ty && p.y <= r.y + r.h + ty,
  );
}
