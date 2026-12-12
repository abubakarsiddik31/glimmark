import { describe, expect, it } from "vitest";
import { rowStart, stepPage } from "./navigation";

const single = { layout: "single", cover: false, numPages: 10 } as const;
const two = { layout: "two", cover: false, numPages: 10 } as const;
const book = { layout: "two", cover: true, numPages: 10 } as const;

describe("rowStart", () => {
  it("is the page itself in the single layout", () => {
    expect(rowStart(7, single)).toBe(7);
  });

  it("pairs pages 1-2, 3-4, … in the two-page view", () => {
    expect([1, 2, 3, 4, 5].map((p) => rowStart(p, two))).toEqual([1, 1, 3, 3, 5]);
  });

  it("puts the cover alone, then pairs 2-3, 4-5, …", () => {
    expect([1, 2, 3, 4, 5].map((p) => rowStart(p, book))).toEqual([1, 2, 2, 4, 4]);
  });
});

describe("stepPage", () => {
  it("moves one page at a time in the single layout, within the document", () => {
    expect(stepPage(3, 1, single)).toBe(4);
    expect(stepPage(3, -1, single)).toBe(2);
    expect(stepPage(1, -1, single)).toBe(1);
    expect(stepPage(10, 1, single)).toBe(10);
  });

  it("moves a whole row in the two-page view", () => {
    expect(stepPage(1, 1, two)).toBe(3);
    expect(stepPage(2, 1, two)).toBe(3);
    expect(stepPage(3, -1, two)).toBe(1);
    expect(stepPage(4, -1, two)).toBe(1);
  });

  it("steps over the lone cover correctly", () => {
    expect(stepPage(1, 1, book)).toBe(2);
    expect(stepPage(2, 1, book)).toBe(4);
    expect(stepPage(3, 1, book)).toBe(4);
    expect(stepPage(2, -1, book)).toBe(1);
    expect(stepPage(4, -1, book)).toBe(2);
  });

  it("stops at the last page", () => {
    expect(stepPage(9, 1, two)).toBe(9);
    expect(stepPage(10, 1, two)).toBe(10);
    expect(stepPage(7, 1, two)).toBe(9);
  });
});
