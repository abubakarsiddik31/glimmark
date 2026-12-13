import { FolderRemoteStore, type GlimmarkDoc } from "@glimmark/core";
import { describe, expect, it } from "vitest";
import { FakeSaf } from "./fakePlugin";
import { SafError } from "./errors";
import { SafFolder } from "./safFolder";

function setup(options?: { listTtlMs?: number }) {
  const plugin = new FakeSaf();
  let clock = 1000;
  const folder = new SafFolder(plugin, () => "content://tree/1", {
    ...options,
    now: () => clock,
  });
  return {
    plugin,
    folder,
    advance(ms: number) {
      clock += ms;
    },
  };
}

describe("SafFolder", () => {
  it("lists names and reads by the provider's id", async () => {
    const { plugin, folder } = setup();
    const id = plugin.seed("a.d1.glimmark.json", "{}");
    expect(await folder.list()).toEqual(["a.d1.glimmark.json"]);
    expect(await folder.read("a.d1.glimmark.json")).toBe("{}");
    expect(plugin.calls).toContain(`readFile:${id}`);
  });

  it("lists once for many reads within the cache time, and again after it", async () => {
    const { plugin, folder, advance } = setup({ listTtlMs: 4000 });
    plugin.seed("a.json", "1");
    plugin.seed("b.json", "2");
    await folder.list();
    await folder.read("a.json");
    await folder.read("b.json");
    await folder.list();
    expect(plugin.calls.filter((c) => c === "listFiles")).toHaveLength(1);
    advance(5000);
    await folder.list();
    expect(plugin.calls.filter((c) => c === "listFiles")).toHaveLength(2);
  });

  it("shares one listing between callers that ask at the same time", async () => {
    const { plugin, folder } = setup();
    plugin.seed("a.json", "1");
    await Promise.all([folder.list(), folder.list(), folder.read("a.json")]);
    expect(plugin.calls.filter((c) => c === "listFiles")).toHaveLength(1);
  });

  it("returns undefined for a file that is not there, after one fresh look", async () => {
    const { plugin, folder } = setup();
    expect(await folder.read("missing.json")).toBeUndefined();
    expect(plugin.calls.filter((c) => c === "listFiles")).toHaveLength(2);
    expect(plugin.calls.some((c) => c.startsWith("readFile"))).toBe(false);
  });

  it("finds a file that arrived after the cached listing", async () => {
    const { plugin, folder } = setup();
    await folder.list();
    plugin.seed("late.json", "hello");
    expect(await folder.read("late.json")).toBe("hello");
  });

  it("recovers when a cached id went stale", async () => {
    const { plugin, folder } = setup();
    const oldId = plugin.seed("a.json", "old");
    await folder.list();
    plugin.files.delete(oldId);
    plugin.seed("a.json", "new");
    expect(await folder.read("a.json")).toBe("new");
  });

  it("prefers the newest file when the provider lists a name twice", async () => {
    const { plugin, folder } = setup();
    plugin.seed("a.json", "older", 10);
    plugin.seed("a.json", "newer", 20);
    expect(await folder.list()).toEqual(["a.json"]);
    expect(await folder.read("a.json")).toBe("newer");
  });

  it("writes through the plugin and sees the result at once", async () => {
    const { plugin, folder } = setup();
    await folder.list();
    await folder.write("a.d1.glimmark.json", '{"x":1}');
    expect(await folder.list()).toEqual(["a.d1.glimmark.json"]);
    await folder.write("a.d1.glimmark.json", '{"x":2}');
    expect(plugin.files.size).toBe(1);
    expect(await folder.read("a.d1.glimmark.json")).toBe('{"x":2}');
  });

  it("refuses names that are not plain file names, without calling the plugin", async () => {
    const { plugin, folder } = setup();
    await expect(folder.write("../evil.json", "x")).rejects.toMatchObject({ code: "INVALID_NAME" });
    expect(plugin.calls).toEqual([]);
  });

  it("turns plugin failures into SafError with the plugin's code", async () => {
    const { plugin, folder } = setup();
    plugin.failNext = { code: "PERMISSION_DENIED", message: "Access to the folder was removed." };
    await expect(folder.list()).rejects.toMatchObject({
      name: "SafError",
      code: "PERMISSION_DENIED",
    });
    plugin.seed("a.json", "1");
    await folder.list();
    plugin.failNext = { code: "IO", message: "Drive is offline." };
    const failed = await folder.read("a.json").catch((e: unknown) => e);
    expect(failed).toBeInstanceOf(SafError);
    expect((failed as SafError).code).toBe("IO");
  });

  it("does not cache a failed listing", async () => {
    const { plugin, folder } = setup();
    plugin.failNext = { code: "UNAVAILABLE", message: "Loading" };
    await expect(folder.list()).rejects.toBeInstanceOf(SafError);
    plugin.seed("a.json", "1");
    expect(await folder.list()).toEqual(["a.json"]);
  });

  it("follows the folder URI when it changes", async () => {
    const plugin = new FakeSaf();
    let uri = "content://tree/1";
    const seen: string[] = [];
    const original = plugin.listFiles.bind(plugin);
    plugin.listFiles = async () => {
      seen.push(uri);
      return original();
    };
    const folder = new SafFolder(plugin, () => uri);
    await folder.list();
    uri = "content://tree/2";
    folder.invalidate();
    await folder.list();
    expect(seen).toEqual(["content://tree/1", "content://tree/2"]);
  });
});

function doc(fingerprint: string, annotationId: string, updatedAt: number): GlimmarkDoc {
  return {
    version: 1,
    fingerprint,
    annotations: {
      [annotationId]: {
        id: annotationId,
        kind: "highlight",
        page: 1,
        rects: [{ x: 0, y: 0, w: 1, h: 0.1 }],
        color: "yellow",
        quote: "q",
        tags: [],
        createdAt: updatedAt,
        updatedAt,
        deviceId: "x",
      },
    },
    bookmarks: {},
  } as GlimmarkDoc;
}

describe("two devices over one provider", () => {
  it("each writes only its own file and reads the merge of both", async () => {
    const plugin = new FakeSaf();
    const phone = new FolderRemoteStore(new SafFolder(plugin, () => "content://tree/1"), "phone");
    const pc = new FolderRemoteStore(new SafFolder(plugin, () => "content://tree/1"), "pc");

    await phone.put(doc("fp", "a", 1));
    await pc.put(doc("fp", "b", 2));
    await phone.put(doc("fp", "a", 3));

    const names = [...plugin.files.values()].map((entry) => entry.file.name).sort();
    expect(names).toEqual(["fp.pc.glimmark.json", "fp.phone.glimmark.json"]);
    const merged = await new FolderRemoteStore(
      new SafFolder(plugin, () => "content://tree/1"),
      "tablet",
    ).get("fp");
    expect(Object.keys(merged?.annotations ?? {}).sort()).toEqual(["a", "b"]);
  });
});

describe("SafFolder PDF copies", () => {
  const pdf = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 7) % 256);

  it("writes a copy in pieces as a PDF and reads it back whole", async () => {
    const { plugin, folder } = setup();
    const data = pdf(1_300_000); // more than two chunks
    await folder.writeBytes!("pdf.abc.glimmark.pdf", data);
    expect(plugin.calls).toContain("beginFolderWrite:pdf.abc.glimmark.pdf:application/pdf");
    expect(plugin.calls.filter((c) => c === "writeOutput").length).toBeGreaterThan(1);
    expect(await folder.list()).toContain("pdf.abc.glimmark.pdf");
    expect(await folder.readBytes!("pdf.abc.glimmark.pdf")).toEqual(data);
    expect(plugin.openStreams()).toBe(0);
  });

  it("answers undefined for a copy that is not there", async () => {
    const { folder } = setup();
    expect(await folder.readBytes!("pdf.missing.glimmark.pdf")).toBeUndefined();
  });

  it("gives up a write that fails half way, removing what was written", async () => {
    const plugin = new FakeSaf();
    const writeOutput = plugin.writeOutput.bind(plugin);
    let pieces = 0;
    plugin.writeOutput = async (o) => {
      if (++pieces === 2) throw { code: "IO", message: "Drive is full" };
      return writeOutput(o);
    };
    const folder = new SafFolder(plugin, () => "content://tree/1");
    await expect(folder.writeBytes!("pdf.abc.glimmark.pdf", pdf(1_300_000))).rejects.toThrow();
    expect(plugin.aborted).toHaveLength(1);
    expect(await folder.list()).not.toContain("pdf.abc.glimmark.pdf");
  });

  it("has no binary methods when the plugin cannot stream", () => {
    const plugin = new FakeSaf();
    const bare = {
      listFiles: plugin.listFiles.bind(plugin),
      readFile: plugin.readFile.bind(plugin),
      writeFile: plugin.writeFile.bind(plugin),
    };
    const folder = new SafFolder(bare, () => "content://tree/1");
    expect(folder.readBytes).toBeUndefined();
    expect(folder.writeBytes).toBeUndefined();
  });
});

describe("SafFolder limits and deletes", () => {
  it("has a lower size limit than the other hosts", () => {
    const { folder } = setup();
    expect(folder.maxBinaryBytes).toBe(100 * 1024 * 1024);
  });

  it("deletes PDF copies by name and refuses anything else", async () => {
    const { plugin, folder } = setup();
    plugin.seedBinary("pdf.abc.glimmark.pdf", new Uint8Array([1]));
    await folder.remove!("pdf.abc.glimmark.pdf");
    expect(await folder.list()).toEqual([]);
    await expect(folder.remove!("a.d1.glimmark.json")).rejects.toThrow(SafError);
  });
});
