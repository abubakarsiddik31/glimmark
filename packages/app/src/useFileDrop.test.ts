import { describe, expect, it } from "vitest";
import { sortDropped } from "./useFileDrop";

const file = (name: string, type = "") => new File(["x"], name, { type });

describe("sortDropped", () => {
  it("keeps PDFs, recognised by type or by extension, and reports the rest", () => {
    const { pdfs, skipped } = sortDropped([
      file("a.pdf", "application/pdf"),
      file("B.PDF"),
      file("notes.txt", "text/plain"),
      file("photo.png", "image/png"),
    ]);
    expect(pdfs.map((p) => p.name)).toEqual(["a.pdf", "B.PDF"]);
    expect(skipped).toEqual(["notes.txt", "photo.png"]);
  });

  it("reads a file only when asked", async () => {
    const { pdfs } = sortDropped([file("a.pdf")]);
    expect(pdfs[0]!.size).toBe(1);
    expect(Array.from(await pdfs[0]!.read())).toEqual([120]);
  });

  it("copes with an empty drop", () => {
    expect(sortDropped([])).toEqual({ pdfs: [], skipped: [] });
  });
});
