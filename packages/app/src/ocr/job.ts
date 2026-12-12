import { nextOcrPage, type OcrEngine, type OcrImage, type OcrWord } from "@glimmark/viewer";
import type { OcrRecord } from "../storage";

export interface OcrProgress {
  /** Pages finished in this run. */
  done: number;
  total: number;
  /** Overall progress, 0..1, counting the page being worked on. */
  fraction: number;
  /** The page being recognized right now. */
  page?: number;
}

export interface OcrJob {
  /** Pages to recognize. */
  pages: number[];
  engine: OcrEngine;
  lang: string;
  /** The page the reader is on; read before each page so the job follows them around. */
  currentPage(): number;
  render(page: number, signal?: AbortSignal): Promise<OcrImage>;
  /** Make the words visible to the viewer. */
  publish(page: number, words: OcrWord[]): void;
  /** Keep the words for next time. A failure here must not stop the job. */
  save(record: OcrRecord): Promise<void>;
  signal?: AbortSignal;
  onProgress?(progress: OcrProgress): void;
}

export interface OcrJobResult {
  done: number;
  cancelled: boolean;
}

const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

/**
 * Recognize pages one at a time, always taking the pending page nearest to the reader, so what
 * they are looking at is ready first and the rest fills in behind. Finished pages are published
 * and saved immediately, so cancelling or failing midway loses nothing already done.
 */
export async function runOcrJob(job: OcrJob): Promise<OcrJobResult> {
  const pending = new Set(job.pages);
  const total = pending.size;
  let done = 0;
  const report = (page: number | undefined, within: number) =>
    job.onProgress?.({ done, total, page, fraction: total === 0 ? 1 : (done + within) / total });

  report(undefined, 0);
  while (pending.size > 0) {
    if (job.signal?.aborted) return { done, cancelled: true };
    const page = nextOcrPage(pending, job.currentPage())!;
    report(page, 0);
    try {
      const image = await job.render(page, job.signal);
      if (job.signal?.aborted) return { done, cancelled: true };
      const words = await job.engine.recognize(image, {
        lang: job.lang,
        signal: job.signal,
        onProgress: (f) => report(page, f),
      });
      job.publish(page, words);
      await job
        .save({ page, words, lang: job.lang, engine: job.engine.id, at: Date.now() })
        .catch(() => undefined);
    } catch (e) {
      if (job.signal?.aborted || isAbort(e)) return { done, cancelled: true };
      throw e;
    }
    pending.delete(page);
    done++;
    report(undefined, 0);
  }
  return { done, cancelled: false };
}
