import { describe, expect, it } from "vitest";
import {
  boundsOf,
  colorToCss,
  distanceToSegment,
  hitTestAnnotation,
  rotatePoint,
  simplifyPath,
  unrotatePoint,
} from "./geometry";
import type { Annotation, Point } from "./types";

const base: Annotation = {
  id: "a",
  kind: "highlight",
  page: 1,
  rects: [{ x: 0.2, y: 0.2, w: 0.4, h: 0.05 }],
  color: "yellow",
  quote: "",
  tags: [],
  createdAt: 1,
  updatedAt: 1,
  deviceId: "d",
};

describe("colorToCss", () => {
  it("maps marker names to theme variables and leaves hex colors alone", () => {
    expect(colorToCss("pink")).toBe("var(--hl-pink)");
    expect(colorToCss("#d92d20")).toBe("#d92d20");
  });
});

describe("points", () => {
  it("rotates like rectangles do and round-trips", () => {
    const p = { x: 0.2, y: 0.7 };
    expect(rotatePoint(p, 90).x).toBeCloseTo(0.3);
    expect(rotatePoint(p, 90).y).toBeCloseTo(0.2);
    for (const r of [0, 90, 180, 270] as const) {
      const back = unrotatePoint(rotatePoint(p, r), r);
      expect(back.x).toBeCloseTo(p.x);
      expect(back.y).toBeCloseTo(p.y);
    }
  });
});

describe("distanceToSegment", () => {
  it("measures to the nearest part of the segment", () => {
    expect(distanceToSegment({ x: 0.5, y: 0.1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(0.1);
    expect(distanceToSegment({ x: 2, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(1);
  });
});

describe("simplifyPath", () => {
  it("collapses a straight run of points to its ends", () => {
    const line: Point[] = Array.from({ length: 20 }, (_, i) => ({ x: i / 19, y: 0.5 }));
    expect(simplifyPath(line, 0.001)).toEqual([line[0], line[19]]);
  });

  it("keeps the corner of an L shape", () => {
    const l: Point[] = [
      { x: 0, y: 0 },
      { x: 0.5, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 0.5 },
      { x: 1, y: 1 },
    ];
    expect(simplifyPath(l, 0.01)).toEqual([l[0], l[2], l[4]]);
  });

  it("leaves tiny paths alone", () => {
    const two: Point[] = [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ];
    expect(simplifyPath(two, 0.1)).toBe(two);
  });
});

describe("boundsOf", () => {
  it("wraps the points with padding, inside the page", () => {
    const b = boundsOf(
      [
        { x: 0.1, y: 0.2 },
        { x: 0.4, y: 0.5 },
      ],
      0.02,
    );
    expect(b.x).toBeCloseTo(0.08);
    expect(b.w).toBeCloseTo(0.34);
    expect(boundsOf([{ x: 0, y: 0 }], 0.05).x).toBe(0);
  });
});

describe("hitTestAnnotation", () => {
  it("hits inside a rectangle and just outside within tolerance", () => {
    expect(hitTestAnnotation(base, { x: 0.3, y: 0.22 }, 0)).toBe(true);
    expect(hitTestAnnotation(base, { x: 0.3, y: 0.4 }, 0.01)).toBe(false);
    expect(hitTestAnnotation(base, { x: 0.61, y: 0.22 }, 0.02)).toBe(true);
  });

  it("hits a drawing near its line, not far from it", () => {
    const ink: Annotation = {
      ...base,
      kind: "ink",
      paths: [
        [
          { x: 0.1, y: 0.5 },
          { x: 0.9, y: 0.5 },
        ],
      ],
      strokeWidth: 0.004,
    };
    expect(hitTestAnnotation(ink, { x: 0.5, y: 0.5 }, 0.01)).toBe(true);
    expect(hitTestAnnotation(ink, { x: 0.5, y: 0.52 }, 0.01, 1.4)).toBe(false);
    expect(hitTestAnnotation(ink, { x: 0.5, y: 0.7 }, 0.01)).toBe(false);
  });

  it("hits a dot (single-point stroke)", () => {
    const dot: Annotation = {
      ...base,
      kind: "ink",
      paths: [[{ x: 0.5, y: 0.5 }]],
      strokeWidth: 0.01,
    };
    expect(hitTestAnnotation(dot, { x: 0.503, y: 0.5 }, 0.005)).toBe(true);
  });

  it("never hits deleted annotations", () => {
    expect(hitTestAnnotation({ ...base, deleted: true }, { x: 0.3, y: 0.22 }, 0.1)).toBe(false);
  });
});
