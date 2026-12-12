import { describe, expect, it } from "vitest";
import {
  OUT_OF_SPACE,
  describeLoadError,
  describeStorageError,
  ensureRoom,
  isQuotaError,
} from "./errors";

describe("isQuotaError", () => {
  it("recognises the names and codes browsers use", () => {
    expect(isQuotaError(new DOMException("full", "QuotaExceededError"))).toBe(true);
    expect(isQuotaError({ code: 22 })).toBe(true);
    expect(isQuotaError({ code: 1014 })).toBe(true);
    expect(isQuotaError(new Error("The quota has been exceeded."))).toBe(true);
  });

  it("ignores other failures", () => {
    expect(isQuotaError(new Error("boom"))).toBe(false);
    expect(isQuotaError(undefined)).toBe(false);
  });
});

describe("messages", () => {
  it("names the file and says what is wrong", () => {
    expect(describeLoadError("invalid", "notes.pdf")).toContain("notes.pdf");
    expect(describeLoadError("damaged", "a.pdf")).toMatch(/damaged/);
    expect(describeLoadError("wrong-password", "a.pdf")).toMatch(/password/);
  });

  it("explains a full disk and any other storage failure differently", () => {
    expect(describeStorageError(new DOMException("x", "QuotaExceededError"), "a")).toBe(
      OUT_OF_SPACE,
    );
    expect(describeStorageError(new Error("x"), "a.pdf")).toContain("a.pdf");
  });
});

describe("ensureRoom", () => {
  it("allows a file that fits", async () => {
    await expect(
      ensureRoom(1_000_000, async () => ({ quota: 100_000_000, usage: 1_000_000 })),
    ).resolves.toBeUndefined();
  });

  it("refuses a file that clearly does not fit", async () => {
    await expect(
      ensureRoom(50_000_000, async () => ({ quota: 60_000_000, usage: 30_000_000 })),
    ).rejects.toSatisfy(isQuotaError);
  });

  it("lets the attempt go ahead when usage can't be measured", async () => {
    await expect(ensureRoom(5_000_000, async () => ({}))).resolves.toBeUndefined();
    await expect(
      ensureRoom(5_000_000, async () => {
        throw new Error("no estimate");
      }),
    ).resolves.toBeUndefined();
  });
});
