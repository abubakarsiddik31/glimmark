import {
  wordsFromBoxes,
  type OcrEngine,
  type OcrImage,
  type OcrRecognizeOptions,
  type OcrWord,
  type RawWordBox,
} from "@glimmark/viewer";
import { createWorker, type Worker } from "tesseract.js";

/**
 * Where Tesseract finds its files. Every URL is on the app's own origin (see `glimmarkOcrAssets`),
 * so recognition works offline and sends nothing to a third party.
 */
export interface TesseractAssets {
  workerPath: string;
  /** A directory holding the `tesseract-core-*-lstm.wasm.js` files; the best match is picked. */
  corePath: string;
  /** A directory holding `<lang>.traineddata.gz` files. */
  langPath: string;
}

/** Words Tesseract is less sure of than this are mostly noise from specks and borders. */
const MIN_CONFIDENCE = 30;

export function defaultTesseractAssets(base = import.meta.env.BASE_URL): TesseractAssets {
  const root = new URL(`${base.replace(/\/?$/, "/")}ocr/`, document.baseURI).href;
  return {
    workerPath: `${root}worker.min.js`,
    corePath: `${root}core`,
    langPath: `${root}lang`,
  };
}

const abortError = () => new DOMException("Recognition was cancelled", "AbortError");

/** Settle with `task`, or reject at once when `signal` aborts (a stopped worker never answers). */
function abortable<T>(task: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return task;
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) return reject(abortError());
    const onAbort = () => reject(abortError());
    signal.addEventListener("abort", onAbort, { once: true });
    task.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

type Page = Awaited<ReturnType<Worker["recognize"]>>["data"];

function wordBoxes(data: Page): RawWordBox[] {
  const boxes: RawWordBox[] = [];
  for (const block of data.blocks ?? [])
    for (const paragraph of block.paragraphs)
      for (const line of paragraph.lines)
        for (const word of line.words)
          boxes.push({
            text: word.text,
            x0: word.bbox.x0,
            y0: word.bbox.y0,
            x1: word.bbox.x1,
            y1: word.bbox.y1,
            confidence: word.confidence,
          });
  return boxes;
}

/**
 * Tesseract running in a Web Worker. The worker starts on first use and is stopped by `dispose`
 * or by cancelling a page, so it never holds memory while nothing is being recognized.
 */
export function createTesseractEngine(
  assets: TesseractAssets = defaultTesseractAssets(),
): OcrEngine {
  let worker: Promise<Worker> | undefined;
  let workerLang = "";
  let onProgress: ((fraction: number) => void) | undefined;

  const stop = async () => {
    const current = worker;
    worker = undefined;
    workerLang = "";
    if (current) await current.then((w) => w.terminate()).catch(() => undefined);
  };

  const start = (lang: string) => {
    workerLang = lang;
    worker = createWorker(lang, 1, {
      workerPath: assets.workerPath,
      corePath: assets.corePath,
      langPath: assets.langPath,
      // Run the worker straight from our own file, and keep the model out of IndexedDB: it is
      // already served from this origin.
      workerBlobURL: false,
      cacheMethod: "none",
      logger: (m) => {
        if (m.status === "recognizing text") onProgress?.(m.progress);
      },
    });
    worker.catch(() => {
      if (workerLang === lang) worker = undefined;
    });
    return worker;
  };

  return {
    id: "tesseract-7",

    async recognize(image: OcrImage, options: OcrRecognizeOptions): Promise<OcrWord[]> {
      const { lang, signal } = options;
      if (signal?.aborted) throw abortError();
      if (worker && workerLang !== lang) await stop();
      const ready = worker ?? start(lang);
      onProgress = options.onProgress;

      const onAbort = () => void stop();
      signal?.addEventListener("abort", onAbort, { once: true });
      try {
        const w = await abortable(ready, signal);
        const { data } = await abortable(w.recognize(image, {}, { blocks: true }), signal);
        return wordsFromBoxes(wordBoxes(data), image.width, image.height, MIN_CONFIDENCE);
      } finally {
        signal?.removeEventListener("abort", onAbort);
        onProgress = undefined;
      }
    },

    dispose: stop,
  };
}
