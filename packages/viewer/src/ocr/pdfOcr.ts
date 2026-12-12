import { OPS } from "pdfjs-dist";
import { getEmbeddedPageText, type LoadedPdf } from "../pdf";
import {
  classifyScan,
  isScannedPage,
  ocrRenderScale,
  samplePages,
  type PageProbe,
  type ScanVerdict,
} from "./scan";
import type { OcrImage } from "./types";

/** Operators that put a bitmap on the page. */
const IMAGE_OPS = new Set<number>(
  Object.entries(OPS)
    .filter(([name]) => /^paint.*Image/.test(name))
    .map(([, code]) => code as number),
);

/** How much text a page has and whether it paints any bitmap. */
export async function probePage(pdf: LoadedPdf, pageNumber: number): Promise<PageProbe> {
  const text = await getEmbeddedPageText(pdf, pageNumber);
  const chars = text.replace(/\s+/g, "").length;
  const page = await pdf.doc.getPage(pageNumber);
  const list = await page.getOperatorList();
  const hasImage = list.fnArray.some((op) => IMAGE_OPS.has(op));
  page.cleanup();
  return { chars, hasImage };
}

/**
 * Look at a few pages that have not been recognized yet and say whether the document is a scan.
 * Cheap enough to run when a document opens.
 */
export async function detectScanned(pdf: LoadedPdf): Promise<ScanVerdict> {
  const candidates = samplePages(pdf.numPages).filter((p) => !pdf.ocr.has(p));
  const probes: PageProbe[] = [];
  for (const page of candidates) probes.push(await probePage(pdf, page));
  return classifyScan(probes);
}

/**
 * Pages that need recognition: image-only pages that have none yet. Reports progress so a long
 * document can show that it is still being inspected.
 */
export async function findScannedPages(
  pdf: LoadedPdf,
  signal?: AbortSignal,
  onProgress?: (inspected: number) => void,
): Promise<number[]> {
  const pages: number[] = [];
  for (let page = 1; page <= pdf.numPages; page++) {
    if (signal?.aborted) break;
    if (!pdf.ocr.has(page) && isScannedPage(await probePage(pdf, page))) pages.push(page);
    onProgress?.(page);
  }
  return pages;
}

/** Draw one page upright (as it is oriented at rotation 0) at a size that suits recognition. */
export async function renderPageForOcr(
  pdf: LoadedPdf,
  pageNumber: number,
  signal?: AbortSignal,
): Promise<OcrImage> {
  const page = await pdf.doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: ocrRenderScale(base.width, base.height) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const task = page.render({ canvas, viewport });
  const stop = () => task.cancel();
  signal?.addEventListener("abort", stop, { once: true });
  try {
    await task.promise;
  } finally {
    signal?.removeEventListener("abort", stop);
  }
  page.cleanup();
  return canvas;
}
