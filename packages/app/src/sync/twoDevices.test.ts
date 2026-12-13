// @vitest-environment node
/// <reference types="node" />
import {
  addAnnotation,
  emptyDoc,
  removeAnnotation,
  setReadingPosition,
  type CatalogEntry,
  type FolderAdapter,
  type GlimmarkDoc,
  type LocalStore,
} from "@glimmark/core";
import { mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SyncManager } from "./SyncManager";

/** A real folder on disk, like the one Google Drive for desktop keeps in sync. */
class DiskFolder implements FolderAdapter {
  constructor(readonly dir: string) {}
  list = () => readdir(this.dir);
  async read(name: string) {
    try {
      return await readFile(join(this.dir, name), "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw e;
    }
  }
  async write(name: string, content: string) {
    await writeFile(join(this.dir, name), content, "utf8");
  }
}

/** The same folder, able to hold copies of the PDFs too. */
class BinaryDiskFolder extends DiskFolder {
  async readBytes(name: string) {
    try {
      return new Uint8Array(await readFile(join(this.dir, name)));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw e;
    }
  }
  async writeBytes(name: string, data: Uint8Array) {
    await writeFile(join(this.dir, name), data);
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

function device(folder: FolderAdapter, id: string, library: CatalogEntry[] = []) {
  const local = new MemLocal();
  const manager = new SyncManager(local, id, Date.now, async () => library);
  manager.setFolder(folder);
  return { local, manager, id };
}

const mark = (id: string, who: string, at: number, fp = "fp1") =>
  addAnnotation(emptyDoc(fp), { id, page: 2, rects: [], quote: id, color: "yellow" }, who, at);

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "glimmark-two-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("two devices through one real folder", () => {
  it("shows a highlight made on the PC on the phone, and keeps both devices' edits", async () => {
    const folder = new DiskFolder(dir);
    const pc = device(folder, "pc");
    const phone = device(folder, "phone");

    await pc.local.put(mark("a", "pc", 1000));
    await pc.manager.syncAll();

    await phone.local.put(emptyDoc("fp1")); // the phone has the same PDF, no highlights yet
    await phone.manager.syncAll();
    expect(Object.keys(phone.local.docs.get("fp1")!.annotations)).toEqual(["a"]);

    // Offline on both, each adds one; then both sync (in either order).
    await phone.local.put(
      addAnnotation(
        phone.local.docs.get("fp1")!,
        { id: "b", page: 3, rects: [], quote: "b", color: "pink" },
        "phone",
        2000,
      ),
    );
    await pc.local.put(
      addAnnotation(
        pc.local.docs.get("fp1")!,
        { id: "c", page: 4, rects: [], quote: "c", color: "blue" },
        "pc",
        2100,
      ),
    );
    await phone.manager.syncAll();
    await pc.manager.syncAll();
    await phone.manager.syncAll();

    const ids = (d: MemLocal) => Object.keys(d.docs.get("fp1")!.annotations).sort();
    expect(ids(pc.local)).toEqual(["a", "b", "c"]);
    expect(ids(phone.local)).toEqual(["a", "b", "c"]);
    // One file per device, never a shared one.
    expect((await readdir(dir)).filter((n: string) => n.startsWith("fp1.")).sort()).toEqual([
      "fp1.pc.glimmark.json",
      "fp1.phone.glimmark.json",
    ]);
  });

  it("carries a delete across devices", async () => {
    const folder = new DiskFolder(dir);
    const pc = device(folder, "pc");
    const phone = device(folder, "phone");
    await pc.local.put(mark("a", "pc", Date.now() - 2000));
    await pc.manager.syncAll();
    await phone.local.put(emptyDoc("fp1"));
    await phone.manager.syncAll();

    await phone.local.put(removeAnnotation(phone.local.docs.get("fp1")!, "a", "phone", Date.now()));
    await phone.manager.syncAll();
    await pc.manager.syncAll();
    expect(pc.local.docs.get("fp1")!.annotations.a?.deleted).toBe(true);
  });

  it("carries the reading position", async () => {
    const folder = new DiskFolder(dir);
    const pc = device(folder, "pc");
    const phone = device(folder, "phone");
    await pc.local.put(setReadingPosition(emptyDoc("fp1"), { page: 42, offset: 0.3 }, "pc", 5000));
    await pc.manager.syncAll();
    await phone.local.put(emptyDoc("fp1"));
    await phone.manager.syncAll();
    expect(phone.local.docs.get("fp1")!.readingPosition?.page).toBe(42);
  });

  it("survives a half-synced file and a sync service's renamed conflict copy", async () => {
    const folder = new DiskFolder(dir);
    const pc = device(folder, "pc");
    await pc.local.put(mark("a", "pc", 1000));
    await pc.manager.syncAll();

    // Drive is still downloading another device's file...
    await writeFile(join(dir, "fp1.tablet.glimmark.json"), '{"version":1,"fingerp', "utf8");
    // ...and made a "(1)" copy of ours.
    await rename(join(dir, "fp1.pc.glimmark.json"), join(dir, "fp1.pc.glimmark (1).json"));

    const phone = device(folder, "phone");
    await phone.local.put(emptyDoc("fp1"));
    await phone.manager.syncAll();
    expect(Object.keys(phone.local.docs.get("fp1")!.annotations)).toEqual(["a"]);
    expect(phone.manager.getStatus().kind).toBe("idle");
  });

  it("lists on the phone the PDFs only the PC has", async () => {
    const folder = new DiskFolder(dir);
    const pc = device(folder, "pc", [
      { fingerprint: "fpA", name: "Contract.pdf", numPages: 12, page: 5, openedAt: 10 },
      { fingerprint: "fpB", name: "Novel.pdf", numPages: 300, page: 1, openedAt: 20 },
    ]);
    await pc.local.put(emptyDoc("fpA"));
    await pc.manager.syncAll();

    const phone = device(folder, "phone");
    await phone.local.put(emptyDoc("fpA"));
    await phone.manager.syncAll();
    expect([...phone.manager.getShelf().keys()].sort()).toEqual(["fpA", "fpB"]);
    expect(phone.manager.getShelf().get("fpB")?.name).toBe("Novel.pdf");
    // The PC does not list its own PDFs back to itself.
    await pc.manager.syncAll();
    expect(pc.manager.getShelf().size).toBe(0);
  });

  it("forgets another folder's shelf when the folder changes", async () => {
    const folderA = new DiskFolder(dir);
    const pc = device(folderA, "pc", [
      { fingerprint: "fpB", name: "Novel.pdf", numPages: 3, page: 1, openedAt: 1 },
    ]);
    await pc.manager.syncAll();
    const phone = device(folderA, "phone");
    await phone.manager.syncAll();
    expect(phone.manager.getShelf().size).toBe(1);
    phone.manager.setFolder(new DiskFolder(await mkdtemp(join(tmpdir(), "glimmark-other-"))));
    expect(phone.manager.getShelf().size).toBe(0);
  });

  describe("copies of the PDFs", () => {
    const novel = { fingerprint: "fpB", name: "Novel", numPages: 300, page: 40, openedAt: 20 };
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);

    function withPdfs(folder: FolderAdapter, id: string, library: CatalogEntry[], on = true) {
      const local = new MemLocal();
      const pdfs = new Map(library.map((e) => [e.fingerprint, bytes]));
      const manager = new SyncManager(local, id, Date.now, async () => library, {
        read: async (fp) => pdfs.get(fp),
        enabled: () => on,
      });
      manager.setFolder(folder);
      return { local, manager };
    }

    it("lets the phone open a PDF that only the PC had", async () => {
      const folder = new BinaryDiskFolder(dir);
      const pc = withPdfs(folder, "pc", [novel]);
      await pc.manager.syncAll();
      await pc.manager.whenUploadsDone();
      expect(await readdir(dir)).toContain("pdf.fpB.glimmark.pdf");
      expect(pc.manager.getUploads()).toMatchObject({ checked: true, error: undefined });
      expect(pc.manager.getUploads().copied.has("fpB")).toBe(true);

      const phone = withPdfs(folder, "phone", []);
      await phone.manager.syncAll();
      const shelved = phone.manager.getShelf().get("fpB");
      expect(shelved?.file).toBe("pdf.fpB.glimmark.pdf");
      expect(phone.manager.canFetchPdfs()).toBe(true);
      expect(await phone.manager.fetchPdf(shelved!.file!)).toEqual(bytes);
    });

    it("uploads nothing while copying is off, but still lists copies already there", async () => {
      const folder = new BinaryDiskFolder(dir);
      const pc = withPdfs(folder, "pc", [novel], false);
      await pc.manager.syncAll();
      await pc.manager.whenUploadsDone();
      expect(await readdir(dir)).not.toContain("pdf.fpB.glimmark.pdf");

      await writeFile(join(dir, "pdf.fpB.glimmark.pdf"), bytes);
      await pc.manager.syncAll();
      const phone = withPdfs(folder, "phone", []);
      await phone.manager.syncAll();
      expect(phone.manager.getShelf().get("fpB")?.file).toBe("pdf.fpB.glimmark.pdf");
    });

    it("never holds up a highlight sync behind an upload", async () => {
      const folder = new BinaryDiskFolder(dir);
      let release!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      const local = new MemLocal();
      const manager = new SyncManager(local, "pc", Date.now, async () => [novel], {
        read: async () => {
          await gate; // a slow PDF read, standing in for a big upload
          return bytes;
        },
        enabled: () => true,
      });
      manager.setFolder(folder);
      await manager.syncAll(); // starts the upload, which is stuck on the gate
      await vi.waitFor(() => expect(manager.getUploads().progress).toEqual({ done: 0, total: 1 }));
      await local.put(mark("a", "pc", 1));
      await manager.syncDoc("fp1"); // finishes although the upload hasn't
      expect(await readdir(dir)).toContain("fp1.pc.glimmark.json");
      expect(await readdir(dir)).not.toContain("pdf.fpB.glimmark.pdf");
      release();
      await manager.whenUploadsDone();
      expect(await readdir(dir)).toContain("pdf.fpB.glimmark.pdf");
      expect(manager.getUploads().progress).toBeUndefined();
    });

    it("deletes a copy only after no device has listed it for a week", async () => {
      const folder = new BinaryDiskFolder(dir) as BinaryDiskFolder & {
        remove(name: string): Promise<void>;
      };
      folder.remove = (name) => rm(join(dir, name));
      await writeFile(join(dir, "pdf.gone.glimmark.pdf"), bytes);
      let now = 1_000;
      const manager = new SyncManager(
        new MemLocal(),
        "pc",
        () => now,
        async () => [],
        {
          read: async () => undefined,
          enabled: () => true,
        },
      );
      manager.setFolder(folder);
      await manager.syncAll();
      now += 6 * 24 * 3600 * 1000;
      await manager.syncAll();
      expect(await readdir(dir)).toContain("pdf.gone.glimmark.pdf");
      now += 2 * 24 * 3600 * 1000;
      await manager.syncAll();
      expect(await readdir(dir)).not.toContain("pdf.gone.glimmark.pdf");
    });

    it("reads only Glimmark's own copies, and nothing from a text-only folder", async () => {
      const phone = withPdfs(new BinaryDiskFolder(dir), "phone", []);
      await writeFile(join(dir, "secret.pdf"), bytes);
      expect(await phone.manager.fetchPdf("secret.pdf")).toBeUndefined();

      const plain = withPdfs(new DiskFolder(dir), "phone", []);
      expect(plain.manager.canFetchPdfs()).toBe(false);
      expect(await plain.manager.fetchPdf("pdf.fpB.glimmark.pdf")).toBeUndefined();
    });
  });
});
