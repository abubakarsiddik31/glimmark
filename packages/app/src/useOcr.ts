import {
  detectScanned,
  findScannedPages,
  renderPageForOcr,
  type LoadedPdf,
  type OcrEngine,
} from "@glimmark/viewer";
import { useCallback, useEffect, useRef, useState } from "react";
import { runOcrJob } from "./ocr/job";
import type { Storage } from "./storage";
import { usePref } from "./usePref";

/** Language recognized when the host does not say otherwise. English ships with the app. */
export const OCR_LANG = "eng";

export type OcrStatus =
  | { kind: "idle" }
  /** Looking through the document for pages that need recognizing, then starting the engine. */
  | { kind: "preparing"; fraction: number }
  | { kind: "running"; done: number; total: number; fraction: number; page?: number }
  | { kind: "done"; count: number }
  /** The document already has text on every page. */
  | { kind: "nothing" }
  | { kind: "error"; message: string };

export type OcrEngineFactory = () => Promise<OcrEngine>;

/** The browser engine, loaded only when someone asks for recognition. */
export const loadTesseractEngine: OcrEngineFactory = async () =>
  (await import("./ocr/tesseractEngine")).createTesseractEngine();

interface Options {
  pdf: LoadedPdf;
  storage: Storage;
  /** The page the reader is on, so those pages are recognized first. */
  currentPage(): number;
  /** Supplied by the host to swap in another engine. */
  createEngine?: OcrEngineFactory;
}

/**
 * Text recognition for scanned documents: restores what was recognized before, notices when the
 * document looks scanned, and runs recognition in the background with progress and cancel.
 */
export function useOcr({ pdf, storage, currentPage, createEngine = loadTesseractEngine }: Options) {
  const [status, setStatus] = useState<OcrStatus>({ kind: "idle" });
  const [scanned, setScanned] = useState(false);
  const [dismissed, setDismissed] = usePref(`ocrDismissed:${pdf.fingerprint}`, false);
  const control = useRef<AbortController | undefined>(undefined);
  const latest = useRef({ currentPage, createEngine });

  useEffect(() => {
    latest.current = { currentPage, createEngine };
  });

  // Bring back text recognized in an earlier visit, then see whether anything is left to do.
  useEffect(() => {
    let live = true;
    void (async () => {
      const cached = await storage.getOcrPages(pdf.fingerprint).catch(() => undefined);
      if (!live) return;
      if (cached && cached.size > 0) {
        pdf.ocr.load([...cached].map(([page, record]) => [page, record.words]));
      }
      const verdict = await detectScanned(pdf).catch(() => "unknown" as const);
      if (live) setScanned(verdict === "scanned");
    })();
    return () => {
      live = false;
    };
  }, [pdf, storage]);

  // Stop quietly when the reader leaves.
  useEffect(() => () => control.current?.abort(), []);

  const start = useCallback(async () => {
    if (control.current) return;
    const abort = new AbortController();
    control.current = abort;
    let engine: OcrEngine | undefined;
    try {
      setStatus({ kind: "preparing", fraction: 0 });
      const pages = await findScannedPages(pdf, abort.signal, (inspected) =>
        setStatus({ kind: "preparing", fraction: inspected / pdf.numPages }),
      );
      if (abort.signal.aborted) return setStatus({ kind: "idle" });
      if (pages.length === 0) {
        setScanned(false);
        return setStatus({ kind: "nothing" });
      }

      setStatus({ kind: "running", done: 0, total: pages.length, fraction: 0 });
      engine = await latest.current.createEngine();
      if (abort.signal.aborted) return setStatus({ kind: "idle" });
      const result = await runOcrJob({
        pages,
        engine,
        lang: OCR_LANG,
        currentPage: () => latest.current.currentPage(),
        render: (page, signal) => renderPageForOcr(pdf, page, signal),
        publish: (page, words) => pdf.ocr.set(page, words),
        save: (record) => storage.putOcrPage(pdf.fingerprint, record),
        signal: abort.signal,
        onProgress: ({ done, total, fraction, page }) =>
          setStatus({ kind: "running", done, total, fraction, page }),
      });
      if (result.cancelled) return setStatus({ kind: "idle" });
      setScanned(false);
      setStatus({ kind: "done", count: result.done });
    } catch (e) {
      console.error("Text recognition failed", e);
      setStatus({
        kind: "error",
        message: "Couldn't recognize the text. Pages finished so far are kept.",
      });
    } finally {
      control.current = undefined;
      await engine?.dispose().catch(() => undefined);
    }
  }, [pdf, storage]);

  const cancel = useCallback(() => control.current?.abort(), []);

  /** Forget recognized text for this document, here and in the cache. */
  const discard = useCallback(async () => {
    control.current?.abort();
    pdf.ocr.clear();
    await storage.clearOcr(pdf.fingerprint).catch(() => undefined);
    setStatus({ kind: "idle" });
    setScanned(true);
  }, [pdf, storage]);

  const clearStatus = useCallback(() => setStatus({ kind: "idle" }), []);

  return {
    status,
    /** The document looks scanned and has pages that could be recognized. */
    scanned,
    /** The reader closed the offer for this document. */
    dismissed,
    dismiss: () => setDismissed(true),
    start,
    cancel,
    discard,
    clearStatus,
    running: status.kind === "preparing" || status.kind === "running",
  };
}
