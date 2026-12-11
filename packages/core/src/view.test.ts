import { describe, expect, it } from "vitest";
import type { Rect } from "./types";
import {
  findAll,
  normalizeRotation,
  rotateRect,
  stepZoom,
  unrotateRect,
  type Rotation,
} from "./view";

const rect: Rect = { x: 0.1, y: 0.2, w: 0.3, h: 0.05 };
const rotations: Rotation[] = [0, 90, 180, 270];

describe("rotation", () => {
  it("normalizes any angle to 0, 90, 180 or 270", () => {
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(450)).toBe(90);
    expect(normalizeRotation(360)).toBe(0);
  });

  it("moves the top-left corner to the right place for each turn", () => {
    // 90° clockwise: the top-left of the page ends up at the top-right of the screen.
    const turned = rotateRect({ x: 0, y: 0, w: 0.2, h: 0.1 }, 90);
    expect(turned.x).toBeCloseTo(0.9);
    expect(turned.y).toBeCloseTo(0);
    expect(turned.w).toBeCloseTo(0.1);
    expect(turned.h).toBeCloseTo(0.2);

    const half = rotateRect({ x: 0, y: 0, w: 0.2, h: 0.1 }, 180);
    expect(half.x).toBeCloseTo(0.8);
    expect(half.y).toBeCloseTo(0.9);
  });

  it.each(rotations)("unrotate undoes rotate (%i°)", (r) => {
    const back = unrotateRect(rotateRect(rect, r), r);
    expect(back.x).toBeCloseTo(rect.x);
    expect(back.y).toBeCloseTo(rect.y);
    expect(back.w).toBeCloseTo(rect.w);
    expect(back.h).toBeCloseTo(rect.h);
  });

  it("four quarter turns come back to the start", () => {
    let r = rect;
    for (let i = 0; i < 4; i++) r = rotateRect(r, 90);
    expect(r.x).toBeCloseTo(rect.x);
    expect(r.y).toBeCloseTo(rect.y);
  });

  it("keeps rectangles inside the page", () => {
    for (const r of rotations) {
      const t = rotateRect({ x: 0.7, y: 0.9, w: 0.3, h: 0.1 }, r);
      expect(t.x).toBeGreaterThanOrEqual(-1e-9);
      expect(t.y).toBeGreaterThanOrEqual(-1e-9);
      expect(t.x + t.w).toBeLessThanOrEqual(1 + 1e-9);
      expect(t.y + t.h).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
});

describe("findAll", () => {
  it("finds every occurrence, ignoring case by default", () => {
    expect(findAll("Deep work, deep WORK, shallow", "deep work")).toEqual([0, 11]);
  });

  it("respects match case", () => {
    expect(findAll("Deep work, deep work", "Deep", true)).toEqual([0]);
  });

  it("does not report overlapping matches", () => {
    expect(findAll("aaaa", "aa")).toEqual([0, 2]);
  });

  it("matches nothing for an empty query", () => {
    expect(findAll("anything", "")).toEqual([]);
  });
});

describe("stepZoom", () => {
  it("steps up and down through the preset levels", () => {
    expect(stepZoom(1, 1)).toBe(1.1);
    expect(stepZoom(1, -1)).toBe(0.9);
  });

  it("moves from an in-between scale to the next preset", () => {
    expect(stepZoom(1.17, 1)).toBe(1.25);
    expect(stepZoom(1.17, -1)).toBe(1.1);
  });

  it("stops at the ends", () => {
    expect(stepZoom(5, 1)).toBe(5);
    expect(stepZoom(0.25, -1)).toBe(0.25);
  });
});
