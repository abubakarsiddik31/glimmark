import { PDFDict, PDFDocument, PDFName, degrees, type PDFArray } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { exportAnnotatedPdf } from "./exportPdf";
import type { Annotation } from "./types";

async function blankPdf(pages = 1, rotate = 0): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    const p = pdf.addPage([600, 800]);
    if (rotate) p.setRotation(degrees(rotate));
  }
  return pdf.save();
}

const base: Annotation = {
  id: "a",
  kind: "highlight",
  page: 1,
  rects: [{ x: 0.1, y: 0.1, w: 0.5, h: 0.05 }],
  color: "yellow",
  quote: "hello",
  tags: [],
  createdAt: 1,
  updatedAt: 1,
  deviceId: "d",
};

async function subtypes(bytes: Uint8Array, page = 0): Promise<string[]> {
  const pdf = await PDFDocument.load(bytes);
  const annots = pdf.getPage(page).node.Annots();
  if (!annots) return [];
  return annots
    .asArray()
    .map((ref) => pdf.context.lookup(ref, PDFDict).get(PDFName.of("Subtype"))?.toString() ?? "");
}

describe("exportAnnotatedPdf", () => {
  it("writes highlights, underlines, strike-throughs and ink as standard annotations", async () => {
    const out = await exportAnnotatedPdf(await blankPdf(), [
      base,
      { ...base, id: "b", kind: "underline", color: "#d92d20" },
      { ...base, id: "c", kind: "strike" },
      {
        ...base,
        id: "d",
        kind: "ink",
        quote: "",
        paths: [
          [
            { x: 0.1, y: 0.1 },
            { x: 0.5, y: 0.5 },
          ],
        ],
        strokeWidth: 0.004,
      },
    ]);
    expect(await subtypes(out)).toEqual(["/Highlight", "/Underline", "/StrikeOut", "/Ink"]);
  });

  it("converts coordinates to PDF space (origin bottom-left)", async () => {
    const out = await exportAnnotatedPdf(await blankPdf(), [base]);
    const pdf = await PDFDocument.load(out);
    const dict = pdf.context.lookup(pdf.getPage(0).node.Annots()!.get(0), PDFDict);
    const rect = (dict.get(PDFName.of("Rect")) as PDFArray)
      .asArray()
      .map((n) => Number(n.toString()));
    expect(rect[0]).toBeCloseTo(60); // 0.1 * 600
    expect(rect[2]).toBeCloseTo(360); // 0.6 * 600
    expect(rect[1]).toBeCloseTo(800 - 0.15 * 800); // bottom edge
    expect(rect[3]).toBeCloseTo(800 - 0.1 * 800); // top edge
  });

  it("draws text boxes onto the page instead of adding an annotation", async () => {
    const before = await blankPdf();
    const out = await exportAnnotatedPdf(before, [
      { ...base, kind: "text", text: "Hello\nworld", fontSize: 0.02, quote: "Hello\nworld" },
    ]);
    expect(await subtypes(out)).toEqual([]);
    expect(out.length).toBeGreaterThan(before.length);
  });

  it("skips deleted annotations and unknown pages", async () => {
    const out = await exportAnnotatedPdf(await blankPdf(), [
      { ...base, deleted: true },
      { ...base, id: "z", page: 9 },
    ]);
    expect(await subtypes(out)).toEqual([]);
  });

  it("puts annotations on the right page", async () => {
    const out = await exportAnnotatedPdf(await blankPdf(3), [{ ...base, page: 2 }]);
    expect(await subtypes(out, 0)).toEqual([]);
    expect(await subtypes(out, 1)).toEqual(["/Highlight"]);
  });

  it("keeps the original bytes untouched", async () => {
    const original = await blankPdf();
    const copy = original.slice();
    await exportAnnotatedPdf(original, [base]);
    expect(original).toEqual(copy);
  });
});
