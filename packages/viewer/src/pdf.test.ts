import { describe, expect, it } from "vitest";
import { OcrPages } from "./ocr/pages";
import {
  PdfLoadError,
  classifyLoadError,
  findInPdf,
  getPageText,
  loadPdf,
  looksLikePdf,
  type LoadedPdf,
} from "./pdf";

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

const named = (name: string, extra: object = {}) =>
  Object.assign(new Error("x"), { name, ...extra });

describe("classifyLoadError", () => {
  it("tells a missing password from a wrong one", () => {
    expect(classifyLoadError(named("PasswordException", { code: 1 })).kind).toBe("password");
    expect(classifyLoadError(named("PasswordException", { code: 2 })).kind).toBe("wrong-password");
  });

  it("separates files that are not PDFs from damaged ones", () => {
    const notPdf = Object.assign(new Error("No PDF header found"), { name: "InvalidPDFException" });
    expect(classifyLoadError(notPdf).kind).toBe("invalid");
    const cut = Object.assign(new Error("Invalid PDF structure."), { name: "InvalidPDFException" });
    expect(classifyLoadError(cut).kind).toBe("damaged");
    expect(classifyLoadError(named("FormatError")).kind).toBe("damaged");
  });

  it("keeps the original error and falls back to unknown", () => {
    const boom = new Error("worker crashed");
    const result = classifyLoadError(boom);
    expect(result).toBeInstanceOf(PdfLoadError);
    expect(result.kind).toBe("unknown");
    expect(result.cause).toBe(boom);
  });

  it("passes a PdfLoadError through unchanged", () => {
    const own = new PdfLoadError("password");
    expect(classifyLoadError(own)).toBe(own);
  });
});

describe("looksLikePdf", () => {
  const bytes = (text: string) => new TextEncoder().encode(text);

  it("accepts the header, even after a little junk", () => {
    expect(looksLikePdf(bytes("%PDF-1.7 ..."))).toBe(true);
    expect(looksLikePdf(bytes("  junk %PDF-1.4"))).toBe(true);
  });

  it("rejects other files and empty ones", () => {
    expect(looksLikePdf(bytes("Just some text"))).toBe(false);
    expect(looksLikePdf(new Uint8Array())).toBe(false);
  });

  it("makes loadPdf fail fast with `invalid`", async () => {
    await expect(loadPdf(bytes("not a pdf"))).rejects.toMatchObject({ kind: "invalid" });
  });
});
