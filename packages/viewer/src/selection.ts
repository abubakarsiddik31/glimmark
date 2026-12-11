import { normalizeRects, unrotateRect, type Rect, type Rotation } from "@glimmark/core";

export interface SelectionInfo {
  /** 1-based page the selection starts on. */
  page: number;
  /** Page-relative line rectangles (0..1), in the page's own orientation. */
  rects: Rect[];
  quote: string;
  /** Bounding box of the selection on screen, for positioning a toolbar. */
  anchor: { left: number; top: number; width: number; height: number };
}

/** Read the user's current text selection as a highlight candidate, or null. */
export function readSelection(root: HTMLElement, rotation: Rotation = 0): SelectionInfo | null {
  const sel = document.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

  const range = sel.getRangeAt(0);
  const start =
    range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
  const pageEl = start?.closest<HTMLElement>("[data-page]");
  if (!pageEl || !root.contains(pageEl)) return null;

  const quote = sel.toString().replace(/\s+/g, " ").trim();
  if (!quote) return null;

  const box = pageEl.getBoundingClientRect();
  const inside = Array.from(range.getClientRects()).filter((r) => {
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    return (
      cx >= box.left &&
      cx <= box.right &&
      cy >= box.top &&
      cy <= box.bottom &&
      r.height < box.height / 2 && // ignore container boxes, keep text runs
      r.width < box.width * 0.995
    );
  });
  // Rectangles are measured as displayed; store them in the page's own orientation.
  const rects = normalizeRects(inside, box).map((r) => unrotateRect(r, rotation));
  if (rects.length === 0) return null;

  const bounds = range.getBoundingClientRect();
  return {
    page: Number(pageEl.dataset.page),
    rects,
    quote,
    anchor: {
      left: bounds.left,
      top: bounds.top,
      width: bounds.width,
      height: bounds.height,
    },
  };
}
