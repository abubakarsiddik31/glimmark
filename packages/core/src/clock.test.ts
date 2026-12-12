import { describe, expect, it } from "vitest";
import { CausalClock } from "./clock";
import { addAnnotation, removeAnnotation } from "./highlights";
import { emptyDoc, mergeDocs } from "./merge";

const input = { id: "a", page: 1, rects: [], quote: "q", color: "yellow" };

describe("CausalClock", () => {
  it("never goes backwards or repeats, even when the wall clock stalls", () => {
    const clock = new CausalClock(() => 1000);
    const [a, b, c] = [clock.tick(), clock.tick(), clock.tick()];
    expect(a).toBe(1000);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
  });

  it("makes an edit after seeing a newer remote edit win, even on a slow clock", () => {
    // PC clock is right; the phone's is an hour behind.
    const pc = new CausalClock(() => 10_000_000);
    const phone = new CausalClock(() => 10_000_000 - 3_600_000);

    const onPc = addAnnotation(emptyDoc("fp"), input, "pc", pc.tick());
    // The phone syncs, sees the highlight, then deletes it.
    phone.observeDoc(onPc);
    const onPhone = removeAnnotation(onPc, "a", "phone", phone.tick());

    expect(mergeDocs(onPc, onPhone).annotations.a?.deleted).toBe(true);
    expect(mergeDocs(onPhone, onPc).annotations.a?.deleted).toBe(true);
  });

  it("without the clock the slow device would lose (what this fixes)", () => {
    const onPc = addAnnotation(emptyDoc("fp"), input, "pc", 10_000_000);
    const onPhone = removeAnnotation(onPc, "a", "phone", 10_000_000 - 3_600_000);
    expect(mergeDocs(onPc, onPhone).annotations.a?.deleted).toBeUndefined();
  });

  it("ignores a clock more than a day in the future", () => {
    const clock = new CausalClock(() => 1_000_000);
    clock.observe(1_000_000 + 2 * 24 * 3_600_000);
    expect(clock.tick()).toBe(1_000_000);
  });

  it("ignores values that are not times", () => {
    const clock = new CausalClock(() => 5);
    clock.observe(Number.NaN);
    expect(clock.tick()).toBe(5);
  });
});
