import { rotatePoint, type Rotation } from "@glimmark/core";
import { describe, expect, it } from "vitest";
import { OcrPages } from "./pages";
import { layoutWord, ocrPageText, rotationMatrix, wordsFromBoxes } from "./words";

describe("wordsFromBoxes", () => {
  it("normalizes pixel boxes to the page", () => {
    const words = wordsFromBoxes(
      [{ text: "Hello", x0: 100, y0: 200, x1: 300, y1: 250 }],
      1000,
      2000,
    );
    expect(words).toEqual([{ text: "Hello", x: 0.1, y: 0.1, w: 0.2, h: 0.025 }]);
  });

  it("keeps reading order and drops empty or degenerate words", () => {
    const words = wordsFromBoxes(
      [
        { text: "one", x0: 0, y0: 0, x1: 10, y1: 10 },
        { text: "  ", x0: 10, y0: 0, x1: 20, y1: 10 },
        { text: "flat", x0: 20, y0: 5, x1: 30, y1: 5 },
        { text: "two", x0: 30, y0: 0, x1: 40, y1: 10 },
      ],
      100,
      100,
    );
    expect(words.map((w) => w.text)).toEqual(["one", "two"]);
  });

  it("clamps boxes that stick out of the image and fixes swapped corners", () => {
    const [word] = wordsFromBoxes([{ text: "edge", x0: 120, y0: 40, x1: 80, y1: 10 }], 100, 100);
    expect(word).toEqual({ text: "edge", x: 0.8, y: 0.1, w: 0.2, h: 0.3 });
  });

  it("drops words below the confidence floor", () => {
    const boxes = [
      { text: "sure", x0: 0, y0: 0, x1: 10, y1: 10, confidence: 91 },
      { text: "~~", x0: 10, y0: 0, x1: 20, y1: 10, confidence: 12 },
      { text: "unrated", x0: 20, y0: 0, x1: 30, y1: 10 },
    ];
    expect(wordsFromBoxes(boxes, 100, 100, 30).map((w) => w.text)).toEqual(["sure", "unrated"]);
  });

  it("collapses inner whitespace", () => {
    const [word] = wordsFromBoxes([{ text: " a \n b ", x0: 0, y0: 0, x1: 5, y1: 5 }], 10, 10);
    expect(word?.text).toBe("a b");
  });

  it("returns nothing for an empty image", () => {
    expect(wordsFromBoxes([{ text: "x", x0: 0, y0: 0, x1: 1, y1: 1 }], 0, 0)).toEqual([]);
  });
});

describe("ocrPageText", () => {
  it("joins words with single spaces, the rule the text layer is matched with", () => {
    const words = wordsFromBoxes(
      ["Deep", "work", "matters."].map((text, i) => ({
        text,
        x0: i * 10,
        y0: 0,
        x1: i * 10 + 8,
        y1: 5,
      })),
      100,
      100,
    );
    expect(ocrPageText(words)).toBe("Deep work matters.");
    expect(ocrPageText([])).toBe("");
  });
});

describe("layoutWord", () => {
  it("places a word in pixels and sizes its font to its height", () => {
    const box = layoutWord({ text: "hi", x: 0.1, y: 0.2, w: 0.05, h: 0.02 }, 600, 800);
    expect(box).toEqual({ left: 60, top: 160, width: 30, height: 16, fontSize: 16 });
  });
});

describe("rotationMatrix", () => {
  const apply = (m: number[], x: number, y: number) => ({
    x: m[0]! * x + m[2]! * y + m[4]!,
    y: m[1]! * x + m[3]! * y + m[5]!,
  });

  it.each([0, 90, 180, 270] as Rotation[])(
    "puts every point where the rotated page draws it (%i deg)",
    (rotation) => {
      const w = 600;
      const h = 800;
      const shownW = rotation % 180 === 0 ? w : h;
      const shownH = rotation % 180 === 0 ? h : w;
      const m = rotationMatrix(rotation, w, h);
      for (const p of [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: 0.25, y: 0.7 },
      ]) {
        const got = apply(m, p.x * w, p.y * h);
        const want = rotatePoint(p, rotation);
        expect(got.x).toBeCloseTo(want.x * shownW, 6);
        expect(got.y).toBeCloseTo(want.y * shownH, 6);
      }
    },
  );
});

describe("OcrPages", () => {
  const words = [{ text: "a", x: 0, y: 0, w: 0.1, h: 0.1 }];

  it("stores pages and bumps the revision", () => {
    const pages = new OcrPages();
    expect(pages.revision).toBe(0);
    pages.set(3, words);
    expect(pages.get(3)).toBe(words);
    expect(pages.has(2)).toBe(false);
    expect(pages.list()).toEqual([3]);
    expect(pages.revision).toBe(1);
  });

  it("tells only the listeners of the page that changed", () => {
    const pages = new OcrPages();
    let one = 0;
    let two = 0;
    let any = 0;
    pages.subscribePage(1, () => one++);
    const off = pages.subscribePage(2, () => two++);
    pages.subscribe(() => any++);
    pages.set(1, words);
    pages.set(2, words);
    off();
    pages.set(2, []);
    expect([one, two, any]).toEqual([1, 1, 3]);
  });

  it("loads many pages in one notification and clears them", () => {
    const pages = new OcrPages();
    let any = 0;
    pages.subscribe(() => any++);
    pages.load([
      [1, words],
      [2, words],
    ]);
    expect(any).toBe(1);
    pages.clear();
    expect(pages.size).toBe(0);
    expect(any).toBe(2);
  });
});
