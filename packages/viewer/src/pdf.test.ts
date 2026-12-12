import { describe, expect, it } from "vitest";
import { OcrPages } from "./ocr/pages";
import { findInPdf, getPageText, type LoadedPdf } from "./pdf";

/** A document whose pages have embedded text `embedded[n - 1]`, and no more than that. */
function fakePdf(embedded: string[], ocr = new OcrPages()): LoadedPdf {
  const doc = {
    getPage: async (n: number) => ({
      getTextContent: async () => ({
        items: embedded[n - 1] ? embedded[n - 1]!.split(" ").map((str) => ({ str })) : [],
      }),
    }),
  };
  return { doc, fingerprint: "fp", numPages: embedded.length, ocr } as unknown as LoadedPdf;
}

const word = (text: string, i: number) => ({ text, x: i * 0.1, y: 0.1, w: 0.08, h: 0.02 });

describe("page text with recognized words", () => {
  it("is the embedded text until a page is recognized", async () => {
    const pdf = fakePdf(["real text", ""]);
    expect(await getPageText(pdf, 1)).toBe("real text");
    expect(await getPageText(pdf, 2)).toBe("");
  });

  it("is the recognized words, joined by single spaces, once they exist", async () => {
    const pdf = fakePdf(["real text", ""]);
    pdf.ocr.set(2, ["Scanned", "page", "text"].map(word));
    expect(await getPageText(pdf, 2)).toBe("Scanned page text");
    expect(await getPageText(pdf, 1)).toBe("real text");
  });

  it("is picked up even after the empty text was read and cached", async () => {
    const pdf = fakePdf([""]);
    expect(await getPageText(pdf, 1)).toBe("");
    pdf.ocr.set(1, ["late", "arrival"].map(word));
    expect(await getPageText(pdf, 1)).toBe("late arrival");
  });

  it("lets find count matches on recognized pages", async () => {
    const pdf = fakePdf(["needle in a haystack", "", ""]);
    pdf.ocr.set(2, ["Needle", "needle"].map(word));
    pdf.ocr.set(3, ["nothing", "here"].map(word));
    expect(await findInPdf(pdf, "needle", false)).toEqual([
      { page: 1, count: 1 },
      { page: 2, count: 2 },
    ]);
    expect(await findInPdf(pdf, "needle", true)).toEqual([
      { page: 1, count: 1 },
      { page: 2, count: 1 },
    ]);
  });

  it("finds phrases that cross word boxes", async () => {
    const pdf = fakePdf([""]);
    pdf.ocr.set(1, ["Deep", "work", "matters"].map(word));
    expect(await findInPdf(pdf, "deep work", false)).toEqual([{ page: 1, count: 1 }]);
  });
});
