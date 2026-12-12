import {
  addAnnotation,
  emptyDoc,
  type FolderAdapter,
  type GlimmarkDoc,
  type LocalStore,
} from "@glimmark/core";
import { describe, expect, it } from "vitest";
import { SyncManager, type SyncStatus } from "./SyncManager";

class MemFolder implements FolderAdapter {
  files = new Map<string, string>();
  failWith?: Error;
  async list() {
    if (this.failWith) throw this.failWith;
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

const highlight = (id: string, device: string, at: number) =>
  addAnnotation(
    emptyDoc("fp"),
    { id, page: 1, rects: [], quote: "q", color: "yellow" },
    device,
    at,
  );

function device(folder: MemFolder, id: string) {
  const local = new MemLocal();
  const manager = new SyncManager(local, id, () => 1000);
  manager.setFolder(folder);
  return { local, manager };
}

describe("SyncManager", () => {
  it("does nothing while sync is off", async () => {
    const local = new MemLocal();
    await local.put(highlight("a", "phone", 1));
    const manager = new SyncManager(local, "phone");
    await manager.syncAll();
    expect(manager.getStatus()).toEqual({ kind: "off" });
  });

  it("reports waiting for permission", () => {
    const manager = new SyncManager(new MemLocal(), "phone");
    manager.setFolder(undefined, true);
    expect(manager.getStatus().kind).toBe("needs-permission");
  });

  it("writes this device's file and records the sync time", async () => {
    const folder = new MemFolder();
    const phone = device(folder, "phone");
    await phone.local.put(highlight("a", "phone", 1));
    await phone.manager.syncAll();
    expect([...folder.files.keys()]).toEqual(["fp.phone.glimmark.json"]);
    expect(phone.manager.getStatus()).toEqual({ kind: "idle", lastSynced: 1000 });
  });

  it("brings another device's highlights across and announces them", async () => {
    const folder = new MemFolder();
    const phone = device(folder, "phone");
    const pc = device(folder, "pc");
    await phone.local.put(highlight("a", "phone", 1));
    await pc.local.put(highlight("b", "pc", 2));

    const seen: GlimmarkDoc[] = [];
    pc.manager.onDocUpdated((d) => seen.push(d));

    await phone.manager.syncAll();
    await pc.manager.syncAll();
    await phone.manager.syncAll();

    expect(Object.keys(seen[0]!.annotations).sort()).toEqual(["a", "b"]);
    expect(Object.keys((await phone.local.get("fp"))!.annotations).sort()).toEqual(["a", "b"]);
  });

  it("does not announce when nothing came from elsewhere", async () => {
    const folder = new MemFolder();
    const phone = device(folder, "phone");
    await phone.local.put(highlight("a", "phone", 1));
    let announced = 0;
    phone.manager.onDocUpdated(() => announced++);
    await phone.manager.syncAll();
    await phone.manager.syncAll();
    expect(announced).toBe(0);
  });

  it("reports an error, keeps going, and recovers", async () => {
    const folder = new MemFolder();
    const phone = device(folder, "phone");
    await phone.local.put(highlight("a", "phone", 1));

    folder.failWith = Object.assign(new Error("gone"), { name: "NotFoundError" });
    await phone.manager.syncAll();
    expect(phone.manager.getStatus()).toEqual({
      kind: "error",
      message: "The sync folder can't be found.",
      lastSynced: undefined,
    });

    folder.failWith = undefined;
    await phone.manager.syncAll();
    expect(phone.manager.getStatus().kind).toBe("idle");
  });

  it("asks to reconnect when the browser takes the folder permission back", async () => {
    const folder = new MemFolder();
    const phone = device(folder, "phone");
    await phone.local.put(highlight("a", "phone", 1));

    folder.failWith = Object.assign(new Error("denied"), { name: "NotAllowedError" });
    await phone.manager.syncAll();
    expect(phone.manager.getStatus()).toEqual({ kind: "needs-permission" });

    // Nothing is attempted until access is granted again.
    folder.failWith = undefined;
    await phone.manager.syncAll();
    expect(phone.manager.getStatus()).toEqual({ kind: "needs-permission" });

    phone.manager.setFolder(folder);
    await phone.manager.syncAll();
    expect(phone.manager.getStatus().kind).toBe("idle");
  });

  it("runs syncs one at a time and notifies listeners of each state", async () => {
    const folder = new MemFolder();
    const phone = device(folder, "phone");
    await phone.local.put(highlight("a", "phone", 1));
    const seen: SyncStatus["kind"][] = [];
    phone.manager.subscribe(() => seen.push(phone.manager.getStatus().kind));

    await Promise.all([phone.manager.syncAll(), phone.manager.syncAll()]);
    expect(seen).toEqual(["syncing", "idle", "syncing", "idle"]);
  });

  it("ignores a sync that finishes after the folder was switched off", async () => {
    const folder = new MemFolder();
    const phone = device(folder, "phone");
    await phone.local.put(highlight("a", "phone", 1));
    const pending = phone.manager.syncAll();
    phone.manager.setFolder(undefined);
    await pending;
    expect(phone.manager.getStatus().kind).toBe("off");
  });
});
