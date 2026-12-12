import { findAll } from "@glimmark/core";
import * as pdfjs from "pdfjs-dist";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { OcrPages } from "./ocr/pages";
import { ocrPageText } from "./ocr/words";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

export interface LoadedPdf {
  doc: PDFDocumentProxy;
  /** Content-based identity of the PDF. Highlights are keyed by this. */
  fingerprint: string;
  numPages: number;
  title?: string;
  /** Text recognized from scanned pages. Find, read aloud and the page views read it from here. */
  ocr: OcrPages;
}

export async function loadPdf(data: Uint8Array): Promise<LoadedPdf> {
  // PDF.js transfers the buffer to its worker, so hand it a copy.
  const doc = await pdfjs.getDocument({ data: data.slice() }).promise;
  const fingerprint = doc.fingerprints[0];
  if (!fingerprint) throw new Error("PDF has no fingerprint");
  const meta = (await doc.getMetadata().catch(() => undefined))?.info as
    { Title?: string } | undefined;
  return {
    doc,
    fingerprint,
    numPages: doc.numPages,
    title: meta?.Title || undefined,
    ocr: new OcrPages(),
  };
}

/** Size of the first page in PDF points, as the page itself is oriented. */
export async function firstPageSize(pdf: LoadedPdf): Promise<{ w: number; h: number }> {
  const page = await pdf.doc.getPage(1);
  const v = page.getViewport({ scale: 1 });
  return { w: v.width, h: v.height };
}

// --- Text -------------------------------------------------------------------------------------

const textCache = new WeakMap<PDFDocumentProxy, Map<number, Promise<string>>>();

/**
 * The text of a page: its non-empty text runs (or, for a scanned page that has been recognized,
 * its words) joined by single spaces. Find and read-aloud both use this, and the on-screen text
 * layer is matched with the same rule so counts agree.
 */
export function getPageText(pdf: LoadedPdf, pageNumber: number): Promise<string> {
  const recognized = pdf.ocr.get(pageNumber);
  if (recognized) return Promise.resolve(ocrPageText(recognized));
  return getEmbeddedPageText(pdf, pageNumber);
}

/** The text PDF.js finds in the page itself: its non-empty text runs joined by single spaces. */
export function getEmbeddedPageText(pdf: LoadedPdf, pageNumber: number): Promise<string> {
  let pages = textCache.get(pdf.doc);
  if (!pages) textCache.set(pdf.doc, (pages = new Map()));
  let text = pages.get(pageNumber);
  if (!text) {
    text = pdf.doc
      .getPage(pageNumber)
      .then((p) => p.getTextContent())
      .then((content) =>
        content.items
          .map((item) => ("str" in item ? item.str : ""))
          .filter((s) => s !== "")
          .join(" "),
      );
    pages.set(pageNumber, text);
  }
  return text;
}

export interface PageMatchCount {
  page: number;
  count: number;
}

/** Count matches on every page that has any, in page order. Stops early when `signal` aborts. */
export async function findInPdf(
  pdf: LoadedPdf,
  query: string,
  matchCase: boolean,
  signal?: AbortSignal,
): Promise<PageMatchCount[]> {
  const results: PageMatchCount[] = [];
  if (!query) return results;
  for (let page = 1; page <= pdf.numPages; page++) {
    if (signal?.aborted) break;
    const count = findAll(await getPageText(pdf, page), query, matchCase).length;
    if (count > 0) results.push({ page, count });
  }
  return results;
}

// --- Contents ---------------------------------------------------------------------------------

export interface OutlineNode {
  title: string;
  /** 1-based page, when the entry points inside the document. */
  page?: number;
  children: OutlineNode[];
}

type RawOutline = {
  title: string;
  dest: string | unknown[] | null;
  items: RawOutline[];
};

/** The document's table of contents with destinations resolved to page numbers. */
export async function getOutline(pdf: LoadedPdf): Promise<OutlineNode[]> {
  const raw = (await pdf.doc.getOutline().catch(() => null)) as RawOutline[] | null;
  if (!raw) return [];

  const resolve = async (dest: RawOutline["dest"]): Promise<number | undefined> => {
    try {
      const explicit = typeof dest === "string" ? await pdf.doc.getDestination(dest) : dest;
      const target = explicit?.[0];
      if (target === undefined || target === null) return undefined;
      if (typeof target === "number") return target + 1;
      return (await pdf.doc.getPageIndex(target as Parameters<typeof pdf.doc.getPageIndex>[0])) + 1;
    } catch {
      return undefined;
    }
  };

  const walk = async (items: RawOutline[]): Promise<OutlineNode[]> =>
    Promise.all(
      items.map(async (item) => ({
        title: item.title,
        page: await resolve(item.dest),
        children: await walk(item.items ?? []),
      })),
    );
  return walk(raw);
}

/**
 * Scale at which the first page fits `containerWidth`, within sane limits. Kept for callers that
 * only need a one-off width fit.
 */
export async function fitWidthScale(pdf: LoadedPdf, containerWidth: number): Promise<number> {
  const { w } = await firstPageSize(pdf);
  const scale = (containerWidth - 48) / w;
  return Math.min(2.5, Math.max(0.5, Math.floor(scale * 100) / 100));
}
