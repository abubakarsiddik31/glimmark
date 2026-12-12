import { describe, expect, it, vi } from "vitest";
import { FakeSaf } from "./fakePlugin";
import { looksLikePdf, readInChunks, toPickedPdf } from "./pdfFiles";

const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 7 + 3) % 256);

describe("readInChunks", () => {
  it("reads a file in pieces of the asked size and closes the stream", async () => {
    const plugin = new FakeSaf();
    const data = bytes(2500);
    plugin.streams.set("content://f/1", data);
    const out = await readInChunks(plugin, "content://f/1", 1000);
    expect(out).toEqual(data);
    expect(plugin.calls.filter((c) => c === "readStream:1000")).toHaveLength(3);
    expect(plugin.openStreams()).toBe(0);
  });

  it("handles an empty file", async () => {
    const plugin = new FakeSaf();
    plugin.streams.set("content://f/e", new Uint8Array());
    expect((await readInChunks(plugin, "content://f/e")).length).toBe(0);
  });

  it("closes the stream when a read fails and reports a SafError", async () => {
    const plugin = new FakeSaf();
    plugin.streams.set("content://f/1", bytes(10));
    plugin.readStream = async () => {
      throw { code: "IO", message: "Drive went offline" };
    };
    await expect(readInChunks(plugin, "content://f/1")).rejects.toMatchObject({ code: "IO" });
    expect(plugin.calls).toContain("closeStream");
  });

  it("reports a file that cannot be opened", async () => {
    const plugin = new FakeSaf();
    await expect(readInChunks(plugin, "content://missing")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("toPickedPdf", () => {
  const file = { uri: "content://f/1", name: "Paper", size: 10, mimeType: "application/pdf" };

  it("names and sizes the file for the library", () => {
    const picked = toPickedPdf({ ...file, size: -1 }, { plugin: new FakeSaf() });
    expect(picked.name).toBe("Paper.pdf");
    expect(picked.size).toBe(0);
  });

  it("uses the fast path when it works, without touching the bridge", async () => {
    const plugin = new FakeSaf();
    const data = bytes(10);
    const fetchUri = vi.fn(async () => data);
    expect(await toPickedPdf(file, { plugin, fetchUri }).read()).toBe(data);
    expect(plugin.calls).toEqual([]);
  });

  it.each([
    ["throws", async () => Promise.reject(new Error("net::ERR_FAILED"))],
    ["answers nothing", async () => undefined],
    ["answers empty for a file with content", async () => new Uint8Array()],
  ])("falls back to chunked reads when the fast path %s", async (_name, fetchUri) => {
    const plugin = new FakeSaf();
    const data = bytes(10);
    plugin.streams.set(file.uri, data);
    expect(await toPickedPdf(file, { plugin, fetchUri }).read()).toEqual(data);
  });

  it("accepts an empty fast-path answer for a file known to be empty", async () => {
    const plugin = new FakeSaf();
    const empty = new Uint8Array();
    const picked = toPickedPdf({ ...file, size: 0 }, { plugin, fetchUri: async () => empty });
    expect(await picked.read()).toBe(empty);
  });

  it("works without a fast path", async () => {
    const plugin = new FakeSaf();
    plugin.streams.set(file.uri, bytes(5));
    expect((await toPickedPdf(file, { plugin }).read()).length).toBe(5);
  });
});

describe("looksLikePdf", () => {
  it("trusts a PDF type, and the name only when the type is generic", () => {
    expect(looksLikePdf({ uri: "u", name: "x", size: 1, mimeType: "application/pdf" })).toBe(true);
    expect(looksLikePdf({ uri: "u", name: "x.pdf", size: 1 })).toBe(true);
    expect(
      looksLikePdf({ uri: "u", name: "x.pdf", size: 1, mimeType: "application/octet-stream" }),
    ).toBe(true);
    expect(looksLikePdf({ uri: "u", name: "x.pdf", size: 1, mimeType: "image/png" })).toBe(false);
    expect(looksLikePdf({ uri: "u", name: "x.txt", size: 1 })).toBe(false);
  });
});
