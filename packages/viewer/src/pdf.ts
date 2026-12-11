import * as pdfjs from "pdfjs-dist";
import type { PDFDocumentProxy } from "pdfjs-dist";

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
}

export async function loadPdf(data: Uint8Array): Promise<LoadedPdf> {
  // PDF.js transfers the buffer to its worker, so hand it a copy.
  const doc = await pdfjs.getDocument({ data: data.slice() }).promise;
  const fingerprint = doc.fingerprints[0];
  if (!fingerprint) throw new Error("PDF has no fingerprint");
  const meta = (await doc.getMetadata().catch(() => undefined))?.info as
    { Title?: string } | undefined;
  return { doc, fingerprint, numPages: doc.numPages, title: meta?.Title || undefined };
}

/** Scale at which the first page fits `containerWidth` (minus padding and scrollbar), within sane limits. */
export async function fitWidthScale(pdf: LoadedPdf, containerWidth: number): Promise<number> {
  const page = await pdf.doc.getPage(1);
  const { width } = page.getViewport({ scale: 1 });
  const scale = (containerWidth - 48) / width;
  return Math.min(2.5, Math.max(0.5, Math.floor(scale * 100) / 100));
}
