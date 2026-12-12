import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChangeGate } from "./changeGate";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(idleFor = 60_000) {
  const onChange = vi.fn();
  let sinceActivity = idleFor;
  const gate = createChangeGate({ onChange, sinceActivity: () => sinceActivity });
  return {
    gate,
    onChange,
    setActivity: (ms: number) => {
      sinceActivity = ms;
    },
  };
}

describe("createChangeGate", () => {
  it("syncs shortly after another device's change, when the app was idle", () => {
    const { gate, onChange } = setup();
    gate.changed();
    vi.advanceTimersByTime(1999);
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("ignores the echo of the app's own use of the folder", () => {
    const { gate, onChange, setActivity } = setup();
    setActivity(1000);
    gate.changed();
    vi.advanceTimersByTime(60_000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("merges a burst of changes into one sync", () => {
    const { gate, onChange } = setup();
    for (let i = 0; i < 5; i++) {
      gate.changed();
      vi.advanceTimersByTime(500);
    }
    vi.advanceTimersByTime(2000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("waits out the minimum gap between syncs it causes", () => {
    const { gate, onChange } = setup();
    gate.changed();
    vi.advanceTimersByTime(2000);
    expect(onChange).toHaveBeenCalledTimes(1);
    gate.changed();
    vi.advanceTimersByTime(10_000);
    expect(onChange).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("can be cancelled", () => {
    const { gate, onChange } = setup();
    gate.changed();
    gate.cancel();
    vi.advanceTimersByTime(60_000);
    expect(onChange).not.toHaveBeenCalled();
  });
});
