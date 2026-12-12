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
  /** Release the document and its worker. Safe to call twice. */
  close(): Promise<void>;
}

/**
 * Why a PDF could not be opened, in terms a reader can act on.
 * - `password`: it is protected and needs a password.
 * - `wrong-password`: a password was given but it is not the right one.
 * - `invalid`: the file is not a PDF at all.
 * - `damaged`: it looks like a PDF but its structure is broken or cut short.
 * - `unknown`: anything else (for example the worker could not start).
 */
export type PdfLoadErrorKind = "password" | "wrong-password" | "invalid" | "damaged" | "unknown";

export class PdfLoadError extends Error {
  constructor(
    readonly kind: PdfLoadErrorKind,
    options?: { cause?: unknown },
  ) {
    super(kind, options);
    this.name = "PdfLoadError";
  }
}

/** PDF.js reports failures as exceptions with a `name`; turn them into a `PdfLoadError`. */
export function classifyLoadError(error: unknown): PdfLoadError {
  if (error instanceof PdfLoadError) return error;
  const { name, code, message } = (error ?? {}) as {
    name?: string;
    code?: number;
    message?: string;
  };
  if (name === "PasswordException") {
    // PDF.js: 1 = a password is needed, 2 = the one given was wrong.
    return new PdfLoadError(code === 2 ? "wrong-password" : "password", { cause: error });
  }
  if (name === "InvalidPDFException") {
    const notPdf = /header|not a pdf/i.test(message ?? "");
    return new PdfLoadError(notPdf ? "invalid" : "damaged", { cause: error });
  }
  if (name === "FormatError" || name === "XRefParseException" || name === "MissingPDFException") {
    return new PdfLoadError("damaged", { cause: error });
  }
  return new PdfLoadError("unknown", { cause: error });
}

export interface LoadOptions {
  /** Password for a protected document. */
  password?: string;
}

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46]; // "%PDF"

/** True when the first kilobyte holds "%PDF", which is where every PDF reader looks for it. */
export function looksLikePdf(data: Uint8Array): boolean {
  const head = data.subarray(0, 1024);
  for (let i = 0; i + 4 <= head.length; i++) {
    if (PDF_MAGIC.every((byte, j) => head[i + j] === byte)) return true;
  }
  return false;
}

/** Open a PDF. Throws a `PdfLoadError` whose `kind` says what went wrong. */
export async function loadPdf(data: Uint8Array, options: LoadOptions = {}): Promise<LoadedPdf> {
  if (!looksLikePdf(data)) throw new PdfLoadError("invalid");
  try {
    // PDF.js transfers the buffer to its worker, so hand it a copy.
    const task = pdfjs.getDocument({ data: data.slice(), password: options.password });
    const doc = await task.promise;
    const fingerprint = doc.fingerprints[0];
    if (!fingerprint) throw new PdfLoadError("damaged");
    const meta = (await doc.getMetadata().catch(() => undefined))?.info as
      { Title?: string } | undefined;
    return {
      doc,
      fingerprint,
      numPages: doc.numPages,
      title: meta?.Title || undefined,
      ocr: new OcrPages(),
      close: () => task.destroy().catch(() => undefined),
    };
  } catch (error) {
    throw classifyLoadError(error);
  }
}

/** Size of the first page in PDF points, as the page itself is oriented. */
export async function firstPageSize(pdf: LoadedPdf): Promise<{ w: number; h: number }> {
  const page = await pdf.doc.getPage(1);
  const v = page.getViewport({ scale: 1 });
  return { w: v.width, h: v.height };
}

/**
 * A small JPEG of one page (the first by default), used as a document's cover. Resolves to
 * undefined when the page can't be drawn: a cover is a nicety and must never block opening.
 */
export async function renderCover(
  pdf: LoadedPdf,
  width = 360,
  pageNumber = 1,
): Promise<Blob | undefined> {
  try {
    const page = await pdf.doc.getPage(pageNumber);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: width / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    await page.render({ canvas, viewport, background: "#ffffff" }).promise;
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.82));
    canvas.width = 0;
    canvas.height = 0;
    return blob ?? undefined;
  } catch {
    return undefined;
  }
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
