import { describe, expect, it } from "vitest";
import { docFileName, FolderRemoteStore, parseDoc, type FolderAdapter } from "./folder";
import { emptyDoc } from "./merge";
import { syncDocument, type LocalStore } from "./sync";
import type { Annotation, GlimmarkDoc } from "./types";

class MemFolder implements FolderAdapter {
  files = new Map<string, string>();
  async list() {
    return [...this.files.keys()];
  }
  async read(name: string) {
    return this.files.get(name);
  }
  async write(name: string, content: string) {
    this.files.set(name, content);
  }
}

class MemLocal implements LocalStore {
  docs = new Map<string, GlimmarkDoc>();
  async get(fp: string) {
    return this.docs.get(fp);
  }
  async put(doc: GlimmarkDoc) {
    this.docs.set(doc.fingerprint, structuredClone(doc));
  }
  async list() {
    return [...this.docs.keys()];
  }
}

function docWith(fp: string, id: string, deviceId: string, updatedAt = 1): GlimmarkDoc {
  const a: Annotation = {
    id,
    kind: "highlight",
    page: 1,
    rects: [],
    color: "yellow",
    quote: "q",
    tags: [],
    createdAt: updatedAt,
    updatedAt,
    deviceId,
  };
  return { ...emptyDoc(fp), annotations: { [id]: a } };
}

describe("FolderRemoteStore", () => {
  it("returns undefined when nothing is stored", async () => {
    expect(await new FolderRemoteStore(new MemFolder(), "phone").get("fp")).toBeUndefined();
  });

  it("writes one file per device and never touches another device's file", async () => {
    const folder = new MemFolder();
    await new FolderRemoteStore(folder, "phone").put(docWith("fp", "1", "phone"));
    await new FolderRemoteStore(folder, "pc").put(docWith("fp", "2", "pc"));
    expect([...folder.files.keys()].sort()).toEqual([
      docFileName("fp", "pc"),
      docFileName("fp", "phone"),
    ]);
  });

  it("merges every device's file on read", async () => {
    const folder = new MemFolder();
    await new FolderRemoteStore(folder, "phone").put(docWith("fp", "1", "phone"));
    await new FolderRemoteStore(folder, "pc").put(docWith("fp", "2", "pc"));
    const doc = await new FolderRemoteStore(folder, "tablet").get("fp");
    expect(Object.keys(doc!.annotations).sort()).toEqual(["1", "2"]);
  });

  it("ignores other PDFs, half-synced files and conflict copies of garbage", async () => {
    const folder = new MemFolder();
    await folder.write(docFileName("other", "pc"), JSON.stringify(docWith("other", "x", "pc")));
    await folder.write("fp.pc.glimmark.json", '{"version":1,"finger');
    await folder.write("fp.pc.glimmark (1).json", "not json");
    await new FolderRemoteStore(folder, "phone").put(docWith("fp", "1", "phone"));
    const doc = await new FolderRemoteStore(folder, "phone").get("fp");
    expect(Object.keys(doc!.annotations)).toEqual(["1"]);
  });

  it("uses a valid conflict copy rather than losing its data", async () => {
    const folder = new MemFolder();
    await folder.write("fp.pc.glimmark (1).json", JSON.stringify(docWith("fp", "copy", "pc")));
    const doc = await new FolderRemoteStore(folder, "phone").get("fp");
    expect(Object.keys(doc!.annotations)).toEqual(["copy"]);
  });
});

describe("two devices syncing through one shared folder", () => {
  it("converge after offline edits, with no shared writes", async () => {
    const shared = new MemFolder();
    const phoneLocal = new MemLocal();
    const pcLocal = new MemLocal();
    const phone = new FolderRemoteStore(shared, "phone");
    const pc = new FolderRemoteStore(shared, "pc");

    await phoneLocal.put(docWith("fp", "p", "phone"));
    await pcLocal.put(docWith("fp", "c", "pc"));

    await syncDocument("fp", phoneLocal, phone);
    await syncDocument("fp", pcLocal, pc);
    await syncDocument("fp", phoneLocal, phone);

    for (const local of [phoneLocal, pcLocal]) {
      expect(Object.keys((await local.get("fp"))!.annotations).sort()).toEqual(["c", "p"]);
    }
  });

  it("goes quiet once both devices agree", async () => {
    const shared = new MemFolder();
    const phoneLocal = new MemLocal();
    const pcLocal = new MemLocal();
    const phone = new FolderRemoteStore(shared, "phone");
    const pc = new FolderRemoteStore(shared, "pc");
    await phoneLocal.put(docWith("fp", "p", "phone"));
    await pcLocal.put(docWith("fp", "c", "pc"));
    for (let i = 0; i < 2; i++) {
      await syncDocument("fp", phoneLocal, phone);
      await syncDocument("fp", pcLocal, pc);
    }
    expect((await syncDocument("fp", phoneLocal, phone)).result).toBe("unchanged");
    expect((await syncDocument("fp", pcLocal, pc)).result).toBe("unchanged");
  });
});

describe("parseDoc", () => {
  it("rejects malformed input", () => {
    expect(parseDoc("")).toBeUndefined();
    expect(parseDoc("[]")).toBeUndefined();
    expect(parseDoc('{"version":2,"fingerprint":"x","annotations":{}}')).toBeUndefined();
    expect(parseDoc('{"version":1,"annotations":{}}')).toBeUndefined();
  });

  it("fills in missing bookmarks", () => {
    expect(parseDoc('{"version":1,"fingerprint":"x","annotations":{}}')?.bookmarks).toEqual({});
  });
});
