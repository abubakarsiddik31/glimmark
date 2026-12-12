import { describe, expect, it } from "vitest";
import {
  classifyScan,
  isScannedPage,
  MIN_TEXT_CHARS,
  nextOcrPage,
  ocrRenderScale,
  samplePages,
} from "./scan";

const scan = { chars: 0, hasImage: true };
const text = { chars: 1800, hasImage: false };
const blank = { chars: 0, hasImage: false };

describe("isScannedPage", () => {
  it("flags an image with no text", () => {
    expect(isScannedPage(scan)).toBe(true);
    expect(isScannedPage({ chars: MIN_TEXT_CHARS - 1, hasImage: true })).toBe(true);
  });

  it("leaves pages with real text alone, even when they hold pictures", () => {
    expect(isScannedPage({ chars: MIN_TEXT_CHARS, hasImage: true })).toBe(false);
    expect(isScannedPage(text)).toBe(false);
  });

  it("does not call an empty page a scan", () => {
    expect(isScannedPage(blank)).toBe(false);
  });
});

describe("classifyScan", () => {
  it("calls a document of image-only pages scanned", () => {
    expect(classifyScan([scan, scan, scan])).toBe("scanned");
  });

  it("calls a text document text", () => {
    expect(classifyScan([text, text, text])).toBe("text");
  });

  it("ignores blank pages", () => {
    expect(classifyScan([blank, scan, blank, scan])).toBe("scanned");
    expect(classifyScan([blank, text, blank])).toBe("text");
  });

  it("needs content to decide", () => {
    expect(classifyScan([])).toBe("unknown");
    expect(classifyScan([blank, blank])).toBe("unknown");
  });

  it("treats a mostly textual document with a few scanned pages as text", () => {
    expect(classifyScan([text, text, text, scan])).toBe("text");
  });

  it("treats an even mix as scanned so the offer is made", () => {
    expect(classifyScan([text, scan])).toBe("scanned");
  });
});

describe("samplePages", () => {
  it("returns every page of a short document", () => {
    expect(samplePages(3)).toEqual([1, 2, 3]);
  });

  it("spreads a long document and keeps the first and last pages", () => {
    const pages = samplePages(300);
    expect(pages).toHaveLength(6);
    expect(pages[0]).toBe(1);
    expect(pages.at(-1)).toBe(300);
    expect([...pages].sort((a, b) => a - b)).toEqual(pages);
  });
});

describe("nextOcrPage", () => {
  it("starts with the page being read", () => {
    expect(nextOcrPage([1, 2, 3, 4, 5], 3)).toBe(3);
  });

  it("then takes the nearest page, preferring the one ahead", () => {
    expect(nextOcrPage([1, 2, 4, 5], 3)).toBe(4);
    expect(nextOcrPage([1, 2, 5], 3)).toBe(2);
    expect(nextOcrPage([1, 9], 5)).toBe(9);
  });

  it("follows the reader when they jump", () => {
    const pending = new Set([2, 3, 40, 41]);
    expect(nextOcrPage(pending, 40)).toBe(40);
    pending.delete(40);
    expect(nextOcrPage(pending, 40)).toBe(41);
  });

  it("is undefined when nothing is left", () => {
    expect(nextOcrPage([], 1)).toBeUndefined();
  });
});

describe("ocrRenderScale", () => {
  it("aims for about 2400 pixels on the long side", () => {
    expect(ocrRenderScale(612, 792) * 792).toBeCloseTo(2400, -1);
  });

  it("stays within sane limits", () => {
    expect(ocrRenderScale(5000, 5000)).toBe(1);
    expect(ocrRenderScale(100, 100)).toBe(4);
    expect(ocrRenderScale(0, 0)).toBe(2);
  });
});
