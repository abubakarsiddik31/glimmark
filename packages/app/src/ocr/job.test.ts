import type { OcrEngine, OcrImage, OcrWord } from "@glimmark/viewer";
import { describe, expect, it } from "vitest";
import type { OcrRecord } from "../storage";
import { runOcrJob, type OcrProgress } from "./job";

const image = {} as OcrImage;
const wordsFor = (page: number): OcrWord[] => [{ text: `p${page}`, x: 0, y: 0, w: 0.1, h: 0.1 }];

function setup(pages: number[], current = () => 1) {
  const order: number[] = [];
  const published = new Map<number, OcrWord[]>();
  const saved: OcrRecord[] = [];
  const progress: OcrProgress[] = [];
  const control = new AbortController();
  let rendering = 0;
  const engine: OcrEngine = {
    id: "fake-1",
    recognize: async () => wordsFor(order.at(-1)!),
    dispose: async () => undefined,
  };
  const job = {
    pages,
    engine,
    lang: "eng",
    currentPage: current,
    render: async (page: number) => {
      order.push(page);
      rendering = page;
      return image;
    },
    publish: (page: number, words: OcrWord[]) => void published.set(page, words),
    save: async (r: OcrRecord) => void saved.push(r),
    signal: control.signal,
    onProgress: (p: OcrProgress) => void progress.push(p),
  };
  return { job, order, published, saved, progress, control, engine, rendering: () => rendering };
}

describe("runOcrJob", () => {
  it("recognizes, publishes and saves every page", async () => {
    const t = setup([1, 2, 3]);
    const result = await runOcrJob(t.job);
    expect(result).toEqual({ done: 3, cancelled: false });
    expect([...t.published.keys()].sort()).toEqual([1, 2, 3]);
    expect(t.saved.map((r) => r.page).sort()).toEqual([1, 2, 3]);
    expect(t.saved[0]).toMatchObject({ lang: "eng", engine: "fake-1" });
  });

  it("does visible pages first, following the reader", async () => {
    let current = 10;
    const t = setup([1, 2, 9, 10, 11, 30], () => current);
    const originalRender = t.job.render;
    t.job.render = async (page) => {
      // The reader scrolls to the end after the first page is picked.
      if (t.order.length === 0) current = 30;
      return originalRender(page);
    };
    await runOcrJob(t.job);
    expect(t.order).toEqual([10, 30, 11, 9, 2, 1]);
  });

  it("reports progress from 0 to 1", async () => {
    const t = setup([4, 5]);
    await runOcrJob(t.job);
    expect(t.progress[0]).toMatchObject({ done: 0, total: 2, fraction: 0 });
    expect(t.progress.at(-1)).toMatchObject({ done: 2, total: 2, fraction: 1 });
    const fractions = t.progress.map((p) => p.fraction);
    expect([...fractions].sort((a, b) => a - b)).toEqual(fractions);
  });

  it("stops when cancelled and keeps what is done", async () => {
    const t = setup([1, 2, 3, 4]);
    t.job.publish = (page, words) => {
      t.published.set(page, words);
      if (page === 2) t.control.abort();
    };
    const result = await runOcrJob(t.job);
    expect(result).toEqual({ done: 2, cancelled: true });
    expect(t.saved.map((r) => r.page)).toEqual([1, 2]);
  });

  it("treats an engine that stopped on abort as a cancel, not a failure", async () => {
    const t = setup([1, 2]);
    t.job.engine = {
      ...t.engine,
      recognize: async () => {
        t.control.abort();
        throw new DOMException("stopped", "AbortError");
      },
    };
    expect(await runOcrJob(t.job)).toEqual({ done: 0, cancelled: true });
  });

  it("carries on when saving fails", async () => {
    const t = setup([1, 2]);
    t.job.save = async () => {
      throw new Error("quota");
    };
    expect(await runOcrJob(t.job)).toEqual({ done: 2, cancelled: false });
    expect(t.published.size).toBe(2);
  });

  it("surfaces engine errors after earlier pages are safe", async () => {
    const t = setup([1, 2]);
    let calls = 0;
    t.job.engine = {
      ...t.engine,
      recognize: async () => {
        if (++calls === 2) throw new Error("worker crashed");
        return wordsFor(1);
      },
    };
    await expect(runOcrJob(t.job)).rejects.toThrow("worker crashed");
    expect(t.saved).toHaveLength(1);
  });

  it("finishes at once when there is nothing to do", async () => {
    const t = setup([]);
    expect(await runOcrJob(t.job)).toEqual({ done: 0, cancelled: false });
    expect(t.progress.at(-1)?.fraction).toBe(1);
  });
});
