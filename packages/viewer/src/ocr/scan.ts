/** A page with fewer characters than this has no real text layer. */
export const MIN_TEXT_CHARS = 12;

/** How many pages to look at when deciding whether a document is scanned. */
export const SAMPLE_PAGES = 6;

export interface PageProbe {
  /** Non-space characters in the page's text layer. */
  chars: number;
  /** The page paints bitmaps, i.e. it is not simply blank. */
  hasImage: boolean;
}

/** True when the page shows an image but carries no usable text: a scan. */
export function isScannedPage(probe: PageProbe): boolean {
  return probe.hasImage && probe.chars < MIN_TEXT_CHARS;
}

export type ScanVerdict = "scanned" | "text" | "unknown";

/**
 * Decide from a handful of probed pages. Blank pages (no text, no image) say nothing. A document
 * is "scanned" when at least half of the pages that have content are image-only.
 */
export function classifyScan(probes: PageProbe[]): ScanVerdict {
  const withContent = probes.filter((p) => p.hasImage || p.chars >= MIN_TEXT_CHARS);
  if (withContent.length === 0) return "unknown";
  const scanned = withContent.filter(isScannedPage).length;
  return scanned * 2 >= withContent.length ? "scanned" : "text";
}

/** Up to `count` page numbers spread over the document, always including the first and last. */
export function samplePages(numPages: number, count = SAMPLE_PAGES): number[] {
  if (numPages <= count) return Array.from({ length: numPages }, (_, i) => i + 1);
  const pages = new Set<number>();
  for (let i = 0; i < count; i++) pages.add(1 + Math.round((i * (numPages - 1)) / (count - 1)));
  return [...pages];
}

/**
 * The next page to recognize: the one closest to where the reader is, preferring pages ahead.
 * Returns undefined when nothing is left.
 */
export function nextOcrPage(pending: Iterable<number>, current: number): number | undefined {
  let best: number | undefined;
  let bestScore = Infinity;
  for (const page of pending) {
    const distance = Math.abs(page - current);
    // Pages behind the reader lose ties against pages ahead.
    const score = distance * 2 + (page < current ? 1 : 0);
    if (score < bestScore) {
      best = page;
      bestScore = score;
    }
  }
  return best;
}

/** Render scale for recognition: the longest side of the bitmap is about `target` pixels. */
export function ocrRenderScale(pageWidth: number, pageHeight: number, target = 2400): number {
  const longest = Math.max(pageWidth, pageHeight);
  if (longest <= 0) return 2;
  return Math.min(4, Math.max(1, target / longest));
}
