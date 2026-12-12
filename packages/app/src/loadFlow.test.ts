import { PdfLoadError, type LoadedPdf } from "@glimmark/viewer";
import { describe, expect, it, vi } from "vitest";
import { loadWithPassword } from "./loadFlow";

const pdf = { fingerprint: "fp" } as LoadedPdf;
const data = new Uint8Array([1]);

/** A document that opens only with the password "open". */
const protectedLoader = vi.fn(async (_: Uint8Array, { password }: { password?: string }) => {
  if (password === undefined) throw new PdfLoadError("password");
  if (password !== "open") throw new PdfLoadError("wrong-password");
  return pdf;
});

describe("loadWithPassword", () => {
  it("opens an ordinary document without asking", async () => {
    const ask = vi.fn();
    const result = await loadWithPassword(data, async () => pdf, ask);
    expect(result).toBe(pdf);
    expect(ask).not.toHaveBeenCalled();
  });

  it("asks once and opens with the right password", async () => {
    const ask = vi.fn(async () => "open");
    expect(await loadWithPassword(data, protectedLoader, ask)).toBe(pdf);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask).toHaveBeenCalledWith(false);
  });

  it("asks again, flagged as a retry, after a wrong password", async () => {
    const answers = ["nope", "still no", "open"];
    const ask = vi.fn(async () => answers.shift());
    expect(await loadWithPassword(data, protectedLoader, ask)).toBe(pdf);
    expect(ask.mock.calls.map((c: unknown[]) => c[0])).toEqual([false, true, true]);
  });

  it("gives up quietly when the reader cancels", async () => {
    expect(await loadWithPassword(data, protectedLoader, async () => undefined)).toBeUndefined();
  });

  it("throws failures that no password can fix", async () => {
    const ask = vi.fn();
    const damaged = async () => {
      throw new PdfLoadError("damaged");
    };
    await expect(loadWithPassword(data, damaged, ask)).rejects.toMatchObject({ kind: "damaged" });
    expect(ask).not.toHaveBeenCalled();
  });
});
