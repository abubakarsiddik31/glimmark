import type { Layout } from "@glimmark/viewer";

interface Spread {
  layout: Layout;
  /** Two-page view with the first page alone, like the cover of a book. */
  cover: boolean;
  numPages: number;
}

/** First page of the row (spread) that `page` is in. One page per row in the single layout. */
export function rowStart(page: number, { layout, cover }: Omit<Spread, "numPages">): number {
  if (layout === "single") return page;
  if (cover) return page <= 1 ? 1 : page - ((page - 2) % 2);
  return page - ((page - 1) % 2);
}

/**
 * The page to go to for "next" and "previous" keys. In the two-page view a step moves a whole row,
 * so the arrow never lands on the page that is already beside the current one.
 */
export function stepPage(page: number, direction: 1 | -1, spread: Spread): number {
  const start = rowStart(page, spread);
  const rowSize = spread.layout === "single" || (spread.cover && start === 1) ? 1 : 2;
  const target = direction === 1 ? start + rowSize : rowStart(start - 1, spread);
  // Already in the last row: stay where you are rather than jump within the row.
  if (target > spread.numPages) return page;
  return Math.max(target, 1);
}
