import { describe, expect, it } from "vitest";
import { docsEqual, emptyDoc, mergeDocs, pruneTombstones } from "./merge";
import type { Annotation, GlimmarkDoc } from "./types";

const FP = "fp-1";

function ann(id: string, over: Partial<Annotation> = {}): Annotation {
  return {
    id,
    kind: "highlight",
    page: 1,
    rects: [{ x: 0.1, y: 0.1, w: 0.5, h: 0.02 }],
    color: "yellow",
    quote: "hello",
    tags: [],
    createdAt: 1,
    updatedAt: 1,
    deviceId: "a",
    ...over,
  };
}

function doc(annotations: Annotation[], extra: Partial<GlimmarkDoc> = {}): GlimmarkDoc {
  return {
    ...emptyDoc(FP),
    annotations: Object.fromEntries(annotations.map((a) => [a.id, a])),
    ...extra,
  };
}

describe("mergeDocs", () => {
  it("keeps highlights made offline on two devices", () => {
    const phone = doc([ann("1", { deviceId: "phone" })]);
    const pc = doc([ann("2", { deviceId: "pc" })]);
    const merged = mergeDocs(phone, pc);
    expect(Object.keys(merged.annotations).sort()).toEqual(["1", "2"]);
  });

  it("newer edit wins", () => {
    const old = doc([ann("1", { note: "old", updatedAt: 1 })]);
    const edited = doc([ann("1", { note: "new", updatedAt: 5, deviceId: "b" })]);
    expect(mergeDocs(old, edited).annotations["1"]?.note).toBe("new");
    expect(mergeDocs(edited, old).annotations["1"]?.note).toBe("new");
  });

  it("a delete beats an older edit and is not resurrected", () => {
    const edited = doc([ann("1", { note: "x", updatedAt: 3 })]);
    const deleted = doc([ann("1", { deleted: true, updatedAt: 4 })]);
    expect(mergeDocs(edited, deleted).annotations["1"]?.deleted).toBe(true);
    expect(mergeDocs(deleted, edited).annotations["1"]?.deleted).toBe(true);
  });

  it("an edit made after a delete wins", () => {
    const deleted = doc([ann("1", { deleted: true, updatedAt: 4 })]);
    const edited = doc([ann("1", { note: "back", updatedAt: 9 })]);
    expect(mergeDocs(deleted, edited).annotations["1"]?.deleted).toBeUndefined();
  });

  it("breaks timestamp ties deterministically by deviceId", () => {
    const a = doc([ann("1", { note: "from-a", updatedAt: 5, deviceId: "a" })]);
    const b = doc([ann("1", { note: "from-b", updatedAt: 5, deviceId: "b" })]);
    expect(mergeDocs(a, b)).toEqual(mergeDocs(b, a));
  });

  it("is commutative, associative and idempotent", () => {
    const x = doc([ann("1", { updatedAt: 2, note: "x" }), ann("2")], {
      readingPosition: { page: 3, offset: 0.2, updatedAt: 10, deviceId: "x" },
    });
    const y = doc([ann("1", { updatedAt: 3, note: "y", deviceId: "y" }), ann("3")], {
      readingPosition: { page: 9, offset: 0.5, updatedAt: 20, deviceId: "y" },
    });
    const z = doc([ann("2", { deleted: true, updatedAt: 7, deviceId: "z" }), ann("4")]);

    expect(docsEqual(mergeDocs(x, y), mergeDocs(y, x))).toBe(true);
    expect(docsEqual(mergeDocs(mergeDocs(x, y), z), mergeDocs(x, mergeDocs(y, z)))).toBe(true);
    expect(docsEqual(mergeDocs(x, x), x)).toBe(true);
  });

  it("converges for many random orderings", () => {
    const rnd = mulberry32(42);
    const docs = Array.from({ length: 6 }, (_, i) =>
      doc(
        Array.from({ length: 5 }, (_, j) =>
          ann(String(j), {
            updatedAt: Math.floor(rnd() * 10),
            deviceId: `d${i}`,
            note: `n${i}-${j}`,
            deleted: rnd() < 0.2 ? true : undefined,
          }),
        ),
      ),
    );
    const fold = (order: GlimmarkDoc[]) => order.reduce((acc, d) => mergeDocs(acc, d));
    const expected = fold(docs);
    for (let n = 0; n < 50; n++) {
      const shuffled = [...docs].sort(() => rnd() - 0.5);
      expect(docsEqual(fold(shuffled), expected)).toBe(true);
    }
  });

  it("latest reading position wins", () => {
    const a = doc([], { readingPosition: { page: 1, offset: 0, updatedAt: 1, deviceId: "a" } });
    const b = doc([], { readingPosition: { page: 40, offset: 0.1, updatedAt: 2, deviceId: "b" } });
    expect(mergeDocs(a, b).readingPosition?.page).toBe(40);
  });

  it("refuses to merge different PDFs", () => {
    expect(() => mergeDocs(emptyDoc("a"), emptyDoc("b"))).toThrow();
  });
});

describe("pruneTombstones", () => {
  it("removes only old tombstones", () => {
    const d = doc([
      ann("old", { deleted: true, updatedAt: 0 }),
      ann("new", { deleted: true, updatedAt: 90 }),
      ann("live", { updatedAt: 0 }),
    ]);
    const pruned = pruneTombstones(d, 100, 50);
    expect(Object.keys(pruned.annotations).sort()).toEqual(["live", "new"]);
  });
});

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
