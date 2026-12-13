import { describe, expect, it } from "vitest";
import {
  activeAnnotations,
  addAnnotation,
  highlightsToCsv,
  highlightsToJson,
  highlightsToMarkdown,
  libraryHighlightsToCsv,
  libraryHighlightsToJson,
  libraryHighlightsToMarkdown,
  liveAnnotations,
  normalizeRects,
  removeAnnotation,
  restoreAnnotation,
  setReadingPosition,
  updateAnnotation,
} from "./highlights";
import { emptyDoc, mergeDocs } from "./merge";
import type { NewAnnotation } from "./highlights";
import { rotateRect, type Rotation } from "./view";
import type { Rect } from "./types";

const page = { left: 100, top: 50, width: 400, height: 800 };
const base: Omit<NewAnnotation, "id"> = {
  page: 1,
  rects: [{ x: 0.1, y: 0.1, w: 0.4, h: 0.02 }],
  quote: "hello",
  color: "yellow",
};

describe("normalizeRects", () => {
  it("converts screen pixels to page fractions", () => {
    const [r] = normalizeRects([{ left: 200, top: 450, width: 200, height: 16 }], page);
    expect(r!.x).toBeCloseTo(0.25);
    expect(r!.y).toBeCloseTo(0.5);
    expect(r!.w).toBeCloseTo(0.5);
    expect(r!.h).toBeCloseTo(0.02);
  });

  it("merges runs on one line into one rect", () => {
    const rects = normalizeRects(
      [
        { left: 120, top: 100, width: 80, height: 16 },
        { left: 200, top: 101, width: 60, height: 15 },
        { left: 262, top: 100, width: 40, height: 16 },
      ],
      page,
    );
    expect(rects).toHaveLength(1);
    expect(rects[0]!.x).toBeCloseTo(0.05);
    expect(rects[0]!.w).toBeCloseTo(0.455);
  });

  it("keeps separate lines separate, in reading order", () => {
    const rects = normalizeRects(
      [
        { left: 120, top: 140, width: 100, height: 16 },
        { left: 120, top: 100, width: 100, height: 16 },
      ],
      page,
    );
    expect(rects.map((r) => r.y)).toEqual([...rects.map((r) => r.y)].sort((a, b) => a - b));
    expect(rects).toHaveLength(2);
  });

  it("drops slivers and clamps to the page", () => {
    expect(normalizeRects([{ left: 120, top: 100, width: 0.2, height: 16 }], page)).toEqual([]);
    const [r] = normalizeRects([{ left: 50, top: 40, width: 600, height: 20 }], page);
    expect(r!.x).toBe(0);
    expect(r!.x + r!.w).toBeLessThanOrEqual(1);
  });

  it("returns nothing for a zero-size page", () => {
    expect(
      normalizeRects([{ left: 0, top: 0, width: 10, height: 10 }], { ...page, width: 0 }),
    ).toEqual([]);
  });
});

describe("normalizeRects on a rotated page", () => {
  // Three text lines in the page's own orientation, each made of several runs (as PDF.js emits).
  const lines: Rect[][] = [
    [
      { x: 0.1, y: 0.2, w: 0.2, h: 0.02 },
      { x: 0.3, y: 0.2005, w: 0.25, h: 0.019 },
      { x: 0.56, y: 0.2, w: 0.3, h: 0.02 },
    ],
    [
      { x: 0.1, y: 0.23, w: 0.4, h: 0.02 },
      { x: 0.51, y: 0.23, w: 0.35, h: 0.02 },
    ],
    [{ x: 0.1, y: 0.26, w: 0.5, h: 0.02 }],
  ];
  const expected = [
    { x: 0.1, y: 0.2, w: 0.76, h: 0.02 },
    { x: 0.1, y: 0.23, w: 0.76, h: 0.02 },
    { x: 0.1, y: 0.26, w: 0.5, h: 0.02 },
  ];

  /** What the browser would report when the page is shown turned by `rotation`. */
  function displayed(rotation: Rotation) {
    const turned = rotation % 180 !== 0;
    const box = { left: 30, top: 20, width: turned ? 800 : 400, height: turned ? 400 : 800 };
    const client = lines.flat().map((r) => {
      const d = rotateRect(r, rotation);
      return {
        left: box.left + d.x * box.width,
        top: box.top + d.y * box.height,
        width: d.w * box.width,
        height: d.h * box.height,
      };
    });
    return { box, client };
  }

  it.each([0, 90, 180, 270] as const)(
    "gives one rect per line, in page orientation, at %i degrees",
    (rotation) => {
      const { box, client } = displayed(rotation);
      const rects = normalizeRects(client, box, rotation);
      expect(rects).toHaveLength(3);
      rects.forEach((r, i) => {
        expect(r.x).toBeCloseTo(expected[i]!.x, 3);
        expect(r.y).toBeCloseTo(expected[i]!.y, 3);
        expect(r.w).toBeCloseTo(expected[i]!.w, 3);
        expect(r.h).toBeCloseTo(expected[i]!.h, 3);
      });
    },
  );

  it("keeps two columns apart when their lines are level", () => {
    const columns: Rect[] = [
      { x: 0.1, y: 0.2, w: 0.35, h: 0.02 },
      { x: 0.55, y: 0.2, w: 0.35, h: 0.02 },
    ];
    for (const rotation of [0, 90, 270] as const) {
      const turned = rotation % 180 !== 0;
      const box = { left: 0, top: 0, width: turned ? 800 : 400, height: turned ? 400 : 800 };
      const client = columns.map((r) => {
        const d = rotateRect(r, rotation);
        return {
          left: d.x * box.width,
          top: d.y * box.height,
          width: d.w * box.width,
          height: d.h * box.height,
        };
      });
      expect(normalizeRects(client, box, rotation)).toHaveLength(2);
    }
  });
});

describe("editing", () => {
  const doc = () => addAnnotation(emptyDoc("fp"), { id: "a", ...base }, "phone", 10);

  it("adds an annotation stamped with device and time", () => {
    const a = doc().annotations.a!;
    expect(a).toMatchObject({ createdAt: 10, updatedAt: 10, deviceId: "phone", kind: "highlight" });
  });

  it("does not mutate its input", () => {
    const before = doc();
    const snapshot = JSON.stringify(before);
    updateAnnotation(before, "a", { note: "x" }, "pc", 20);
    removeAnnotation(before, "a", "pc", 20);
    expect(JSON.stringify(before)).toBe(snapshot);
  });

  it("an edit on one device beats an older state on another after merge", () => {
    const phone = doc();
    const pc = updateAnnotation(phone, "a", { note: "from pc" }, "pc", 20);
    expect(mergeDocs(phone, pc).annotations.a!.note).toBe("from pc");
    expect(mergeDocs(pc, phone).annotations.a!.note).toBe("from pc");
  });

  it("delete is a tombstone that survives a merge with an older copy", () => {
    const phone = doc();
    const pc = removeAnnotation(phone, "a", "pc", 20);
    expect(activeAnnotations(mergeDocs(phone, pc))).toHaveLength(0);
  });

  it("restore brings a deleted highlight back and wins the merge", () => {
    const deleted = removeAnnotation(doc(), "a", "pc", 20);
    const restored = restoreAnnotation(deleted, "a", "pc", 30);
    expect(activeAnnotations(mergeDocs(deleted, restored))).toHaveLength(1);
  });

  it("ignores edits to unknown or deleted annotations", () => {
    const d = doc();
    expect(updateAnnotation(d, "missing", { note: "x" }, "pc", 1)).toBe(d);
    const deleted = removeAnnotation(d, "a", "pc", 20);
    expect(updateAnnotation(deleted, "a", { note: "x" }, "pc", 30)).toBe(deleted);
  });
});

describe("queries and export", () => {
  it("lists live annotations in reading order", () => {
    let d = emptyDoc("fp", "Book");
    d = addAnnotation(d, { id: "late", ...base, page: 3 }, "x", 1);
    d = addAnnotation(
      d,
      { id: "low", ...base, page: 1, rects: [{ x: 0, y: 0.8, w: 0.1, h: 0.02 }] },
      "x",
      1,
    );
    d = addAnnotation(
      d,
      { id: "high", ...base, page: 1, rects: [{ x: 0, y: 0.1, w: 0.1, h: 0.02 }] },
      "x",
      1,
    );
    d = removeAnnotation(d, "late", "x", 2);
    expect(activeAnnotations(d).map((a) => a.id)).toEqual(["high", "low"]);
  });

  it("exports Markdown with page numbers and notes", () => {
    let d = emptyDoc("fp", "Deep Work");
    d = addAnnotation(
      d,
      { id: "a", ...base, quote: "A  quote\nwith breaks", note: "my note" },
      "x",
      1,
    );
    const md = highlightsToMarkdown(d);
    expect(md).toContain("# Deep Work");
    expect(md).toContain("> A quote with breaks");
    expect(md).toContain("> — p. 1");
    expect(md).toContain("my note");
  });

  it("records reading position", () => {
    const d = setReadingPosition(emptyDoc("fp"), { page: 4, offset: 0.3 }, "pc", 5);
    expect(d.readingPosition).toEqual({ page: 4, offset: 0.3, updatedAt: 5, deviceId: "pc" });
  });

  it("keeps the annotations map itself when only the reading position changes", () => {
    const before = addAnnotation(emptyDoc("fp"), { id: "a", ...base }, "pc", 1);
    const after = setReadingPosition(before, { page: 2, offset: 0 }, "pc", 2);
    expect(after.annotations).toBe(before.annotations);
  });

  it("lists live annotations in reading order from the map alone", () => {
    let d = addAnnotation(emptyDoc("fp"), { id: "late", ...base, page: 3 }, "pc", 1);
    d = addAnnotation(d, { id: "early", ...base, page: 1 }, "pc", 2);
    d = addAnnotation(d, { id: "gone", ...base, page: 2 }, "pc", 3);
    d = removeAnnotation(d, "gone", "pc", 4);
    expect(liveAnnotations(d.annotations).map((a) => a.id)).toEqual(["early", "late"]);
  });
});

describe("CSV and JSON export", () => {
  const base = emptyDoc("fp", "Book");
  let doc = addAnnotation(
    base,
    { id: "b", page: 4, rects: [], quote: 'He said "hi",\nthen left', color: "yellow" },
    "pc",
    Date.UTC(2026, 0, 2),
  );
  doc = addAnnotation(
    doc,
    { id: "a", page: 1, rects: [], quote: "=SUM(A1)", color: "blue" },
    "pc",
    Date.UTC(2026, 0, 1),
  );
  doc = updateAnnotation(doc, "a", { note: "formula-looking" }, "pc", Date.UTC(2026, 0, 3));

  it("writes CSV in page order, quoting and defusing cells", () => {
    const lines = highlightsToCsv(doc).split("\r\n");
    expect(lines[0]).toBe("page,kind,color,text,note,created,updated");
    expect(lines[1]).toBe(
      "1,highlight,blue,'=SUM(A1),formula-looking,2026-01-01T00:00:00.000Z,2026-01-03T00:00:00.000Z",
    );
    expect(lines[2]).toContain('"He said ""hi"", then left"');
    expect(lines.at(-1)).toBe("");
  });

  it("writes JSON with the title and one object per mark", () => {
    const parsed = JSON.parse(highlightsToJson(doc));
    expect(parsed.title).toBe("Book");
    expect(parsed.highlights.map((h: { page: number }) => h.page)).toEqual([1, 4]);
    expect(parsed.highlights[0]).toMatchObject({ kind: "highlight", note: "formula-looking" });
  });
});

describe("whole-library export", () => {
  const book = (fp: string, title: string, quote?: string) => {
    const doc = emptyDoc(fp, title);
    return quote
      ? addAnnotation(doc, { id: `${fp}-1`, page: 2, rects: [], quote, color: "pink" }, "pc", 1)
      : doc;
  };
  const docs = [
    book("a", "Novel", "First line"),
    book("b", "Empty"),
    book("c", "Paper", "@result"),
  ];

  it("puts each mark on a row with its document's title", () => {
    const lines = libraryHighlightsToCsv(docs).split("\r\n");
    expect(lines[0]).toBe("document,page,kind,color,text,note,created,updated");
    expect(lines[1]).toMatch(/^Novel,2,highlight,pink,First line,,/);
    expect(lines[2]).toMatch(/^Paper,2,highlight,pink,'@result,,/);
    expect(lines).toHaveLength(4);
  });

  it("lists documents that have marks in JSON and Markdown", () => {
    const parsed = JSON.parse(libraryHighlightsToJson(docs));
    expect(parsed.documents.map((d: { title: string }) => d.title)).toEqual(["Novel", "Paper"]);
    const md = libraryHighlightsToMarkdown(docs);
    expect(md.startsWith("# Highlights\n\n## Novel\n")).toBe(true);
    expect(md).toContain("## Paper");
    expect(md).not.toContain("Empty");
  });
});
