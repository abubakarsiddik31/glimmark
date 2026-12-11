import { describe, expect, it } from "vitest";
import { describeStatus, timeAgo } from "./useSyncStatus";

describe("timeAgo", () => {
  const now = 1_000_000_000;
  it.each([
    [10_000, "just now"],
    [120_000, "2 min ago"],
    [3 * 3600_000, "3 h ago"],
    [2 * 86400_000, "2 d ago"],
  ])("%i ms ago reads %s", (ms, text) => expect(timeAgo(now - ms, now)).toBe(text));
});

describe("describeStatus", () => {
  it("covers every state in plain words", () => {
    expect(describeStatus({ kind: "off" })).toBe("Saved on this device");
    expect(describeStatus({ kind: "needs-permission" })).toBe("Reconnect folder");
    expect(describeStatus({ kind: "syncing" })).toBe("Syncing…");
    expect(describeStatus({ kind: "error", message: "Can't reach the sync folder." })).toBe(
      "Can't reach the sync folder.",
    );
    expect(describeStatus({ kind: "idle" }, "Glimmark")).toBe("Folder: Glimmark");
  });
});
