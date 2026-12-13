import { describe, expect, it } from "vitest";
import {
  FolderCatalog,
  catalogFileName,
  isCatalogFile,
  mergeCatalogs,
  newerTags,
  parseCatalog,
  type Catalog,
  type CatalogEntry,
} from "./catalog";
import { FolderRemoteStore, type FolderAdapter } from "./folder";

class Mem implements FolderAdapter {
  files = new Map<string, string>();
  async list() {
    return [...this.files.keys()];
  }
  async read(n: string) {
    return this.files.get(n);
  }
  async write(n: string, c: string) {
    this.files.set(n, c);
  }
}

const entry = (fingerprint: string, over: Partial<CatalogEntry> = {}): CatalogEntry => ({
  fingerprint,
  name: `${fingerprint}.pdf`,
  numPages: 10,
  page: 1,
  openedAt: 100,
  ...over,
});

describe("catalog files", () => {
  it("are named so every platform's existing file rules allow them", () => {
    const name = catalogFileName("dev1");
    expect(name).toBe("library.dev1.glimmark.json");
    expect(name.endsWith(".glimmark.json")).toBe(true);
    expect(isCatalogFile(name)).toBe(true);
    expect(isCatalogFile("abc.dev1.glimmark.json")).toBe(false);
  });

  it("are not mistaken for a document by the highlight store", async () => {
    const folder = new Mem();
    await new FolderCatalog(folder, "dev1").write([entry("library")]);
    const store = new FolderRemoteStore(folder, "dev2");
    expect(await store.get("library")).toBeUndefined();
  });
});

describe("parseCatalog", () => {
  it("rejects garbage and wrong versions", () => {
    expect(parseCatalog("nope")).toBeUndefined();
    expect(parseCatalog("null")).toBeUndefined();
    expect(parseCatalog('{"version":2}')).toBeUndefined();
    expect(parseCatalog('{"version":1,"deviceId":"d"}')).toBeUndefined();
  });

  it("drops broken entries and keeps good ones", () => {
    const text = JSON.stringify({
      version: 1,
      deviceId: "d",
      entries: { a: entry("a"), b: { fingerprint: 5 }, c: null },
    });
    expect(Object.keys(parseCatalog(text)!.entries)).toEqual(["a"]);
  });
});

describe("mergeCatalogs", () => {
  const cat = (deviceId: string, ...entries: CatalogEntry[]): Catalog => ({
    version: 1,
    deviceId,
    entries: Object.fromEntries(entries.map((e) => [e.fingerprint, e])),
  });

  it("lists each document once, newest opened wins", () => {
    const merged = mergeCatalogs([
      cat("a", entry("x", { page: 3, openedAt: 100 })),
      cat("b", entry("x", { page: 9, openedAt: 200 }), entry("y")),
    ]);
    expect([...merged.keys()].sort()).toEqual(["x", "y"]);
    expect(merged.get("x")!.page).toBe(9);
  });

  it("keeps the folder file name even when it is on the older entry", () => {
    const merged = mergeCatalogs([
      cat("a", entry("x", { openedAt: 100, file: "Book [x].pdf" })),
      cat("b", entry("x", { openedAt: 200 })),
    ]);
    expect(merged.get("x")!.file).toBe("Book [x].pdf");
    expect(merged.get("x")!.openedAt).toBe(200);
  });

  it("gives the same answer whatever order the catalogs come in", () => {
    const a = cat("a", entry("x", { openedAt: 5 }));
    const b = cat("b", entry("x", { openedAt: 5, name: "other.pdf" }));
    expect([...mergeCatalogs([a, b])]).toEqual([...mergeCatalogs([b, a])]);
  });
});

describe("FolderCatalog", () => {
  it("shows a second device what the first has", async () => {
    const folder = new Mem();
    await new FolderCatalog(folder, "pc").write([entry("x"), entry("y")]);
    const seen = await new FolderCatalog(folder, "phone").read();
    expect([...seen.keys()].sort()).toEqual(["x", "y"]);
  });

  it("leaves this device's own file out of what it reads", async () => {
    const folder = new Mem();
    const pc = new FolderCatalog(folder, "pc");
    await pc.write([entry("x")]);
    expect((await pc.read()).size).toBe(0);
  });

  it("writes only this device's file, and only when something changed", async () => {
    const folder = new Mem();
    const c = new FolderCatalog(folder, "pc");
    expect(await c.write([entry("x")])).toBe(true);
    expect(await c.write([entry("x")])).toBe(false);
    expect(await c.write([entry("x", { page: 4 })])).toBe(true);
    expect([...folder.files.keys()]).toEqual(["library.pc.glimmark.json"]);
  });

  it("skips an unreadable file instead of failing", async () => {
    const folder = new Mem();
    folder.files.set("library.bad.glimmark.json", "{half");
    await new FolderCatalog(folder, "pc").write([entry("x")]);
    expect((await new FolderCatalog(folder, "phone").read()).size).toBe(1);
  });

  it("reads a sync service's renamed copy too", async () => {
    const folder = new Mem();
    folder.files.set(
      "library.pc.glimmark (1).json",
      JSON.stringify({ version: 1, deviceId: "pc", entries: { z: entry("z") } }),
    );
    expect((await new FolderCatalog(folder, "phone").read()).has("z")).toBe(true);
  });
});

describe("tags in the catalog", () => {
  const cat = (deviceId: string, ...entries: CatalogEntry[]): Catalog => ({
    version: 1,
    deviceId,
    entries: Object.fromEntries(entries.map((e) => [e.fingerprint, e])),
  });

  it("are read only with their change time, and cleaned", () => {
    const text = (e: object) => JSON.stringify(cat("d", e as CatalogEntry));
    const withTime = parseCatalog(
      text(entry("a", { tags: [" work ", 3, ""] as never, tagsAt: 5 })),
    );
    expect(withTime?.entries.a).toMatchObject({ tags: ["work"], tagsAt: 5 });
    const without = parseCatalog(text(entry("a", { tags: ["work"] })));
    expect(without?.entries.a).not.toHaveProperty("tags");
  });

  it("merge newest change first, whichever device opened the document last", () => {
    const merged = mergeCatalogs([
      cat("pc", entry("a", { openedAt: 900, tags: ["old"], tagsAt: 1 })),
      cat("phone", entry("a", { openedAt: 100, tags: [], tagsAt: 2 })),
      cat("tablet", entry("a", { openedAt: 500 })),
    ]).get("a");
    expect(merged).toMatchObject({ openedAt: 900, tags: [], tagsAt: 2 });
  });

  it("are taken only when changed after this device's own", () => {
    const remote = entry("a", { tags: ["x"], tagsAt: 10 });
    expect(newerTags(undefined, remote)).toEqual({ tags: ["x"], tagsAt: 10 });
    expect(newerTags(9, remote)).toEqual({ tags: ["x"], tagsAt: 10 });
    expect(newerTags(10, remote)).toBeUndefined();
    expect(newerTags(undefined, entry("a"))).toBeUndefined();
    expect(newerTags(undefined, undefined)).toBeUndefined();
  });

  it("rewrite the catalog when only the tags changed", async () => {
    const folder = new Mem();
    const catalog = new FolderCatalog(folder, "pc");
    expect(await catalog.write([entry("a", { tags: ["x"], tagsAt: 1 })])).toBe(true);
    expect(await catalog.write([entry("a", { tags: ["x"], tagsAt: 1 })])).toBe(false);
    expect(await catalog.write([entry("a", { tags: ["y"], tagsAt: 2 })])).toBe(true);
  });
});
