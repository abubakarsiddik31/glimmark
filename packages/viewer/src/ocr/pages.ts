import type { OcrWord } from "./types";

/**
 * The recognized text of one document, held in memory so the page views, find and read aloud all
 * see the same thing. Pages are replaced whole; every change bumps `revision`.
 */
export class OcrPages {
  private readonly pages = new Map<number, readonly OcrWord[]>();
  private readonly pageListeners = new Map<number, Set<() => void>>();
  private readonly allListeners = new Set<() => void>();
  private rev = 0;

  get revision(): number {
    return this.rev;
  }

  get size(): number {
    return this.pages.size;
  }

  has(page: number): boolean {
    return this.pages.has(page);
  }

  get(page: number): readonly OcrWord[] | undefined {
    return this.pages.get(page);
  }

  /** Page numbers that have recognized text, ascending. */
  list(): number[] {
    return [...this.pages.keys()].sort((a, b) => a - b);
  }

  set(page: number, words: readonly OcrWord[]): void {
    this.pages.set(page, words);
    this.changed([page]);
  }

  /** Add many pages at once, e.g. results restored from the cache. */
  load(entries: Iterable<[number, readonly OcrWord[]]>): void {
    const touched: number[] = [];
    for (const [page, words] of entries) {
      this.pages.set(page, words);
      touched.push(page);
    }
    if (touched.length > 0) this.changed(touched);
  }

  clear(): void {
    const touched = [...this.pages.keys()];
    this.pages.clear();
    if (touched.length > 0) this.changed(touched);
  }

  /** Called when the text of `page` changes. Returns an unsubscribe function. */
  subscribePage = (page: number, listener: () => void): (() => void) => {
    let set = this.pageListeners.get(page);
    if (!set) this.pageListeners.set(page, (set = new Set()));
    const mine = set;
    mine.add(listener);
    return () => {
      mine.delete(listener);
      if (mine.size === 0) this.pageListeners.delete(page);
    };
  };

  /** Called after any change. Returns an unsubscribe function. */
  subscribe = (listener: () => void): (() => void) => {
    this.allListeners.add(listener);
    return () => {
      this.allListeners.delete(listener);
    };
  };

  private changed(pages: number[]): void {
    this.rev++;
    for (const page of pages) this.pageListeners.get(page)?.forEach((fn) => fn());
    this.allListeners.forEach((fn) => fn());
  }
}
