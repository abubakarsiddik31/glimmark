import { describe, expect, it } from "vitest";
import { emptyDoc } from "./merge";
import { syncAll, syncDocument, type LocalStore, type RemoteStore } from "./sync";
import type { Annotation, GlimmarkDoc } from "./types";

class MemStore implements LocalStore, RemoteStore {
  docs = new Map<string, GlimmarkDoc>();
  puts = 0;
  async get(fp: string) {
    return this.docs.get(fp);
  }
  async put(doc: GlimmarkDoc) {
    this.puts++;
    this.docs.set(doc.fingerprint, structuredClone(doc));
  }
  async list() {
    return [...this.docs.keys()];
  }
}

function withAnnotation(fp: string, id: string, deviceId: string, updatedAt = 1): GlimmarkDoc {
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

describe("syncDocument", () => {
  it("pushes a local-only document", async () => {
    const local = new MemStore();
    const remote = new MemStore();
    await local.put(withAnnotation("f", "1", "phone"));
    const { result } = await syncDocument("f", local, remote);
    expect(result).toBe("pushed");
    expect(Object.keys((await remote.get("f"))!.annotations)).toEqual(["1"]);
  });

  it("pulls a remote-only document", async () => {
    const local = new MemStore();
    const remote = new MemStore();
    await remote.put(withAnnotation("f", "1", "pc"));
    const { result } = await syncDocument("f", local, remote);
    expect(result).toBe("pulled");
    expect(await local.get("f")).toBeDefined();
  });

  it("does nothing when already in sync", async () => {
    const local = new MemStore();
    const remote = new MemStore();
    await local.put(withAnnotation("f", "1", "phone"));
    await syncDocument("f", local, remote);
    const putsBefore = remote.puts;
    const { result } = await syncDocument("f", local, remote);
    expect(result).toBe("unchanged");
    expect(remote.puts).toBe(putsBefore);
  });

  it("merges two devices working offline", async () => {
    const remote = new MemStore();
    const phone = new MemStore();
    const pc = new MemStore();
    await phone.put(withAnnotation("f", "p", "phone"));
    await pc.put(withAnnotation("f", "c", "pc"));

    await syncDocument("f", phone, remote);
    await syncDocument("f", pc, remote);
    await syncDocument("f", phone, remote);

    for (const store of [phone, pc, remote]) {
      expect(Object.keys((await store.get("f"))!.annotations).sort()).toEqual(["c", "p"]);
    }
  });

  it("self-heals after another device overwrites the remote", async () => {
    const remote = new MemStore();
    const phone = new MemStore();
    await phone.put(withAnnotation("f", "p", "phone"));
    await syncDocument("f", phone, remote);

    // PC pushed without having seen the phone's highlight (lost update).
    await remote.put(withAnnotation("f", "c", "pc"));
    expect(Object.keys((await remote.get("f"))!.annotations)).toEqual(["c"]);

    await syncDocument("f", phone, remote);
    expect(Object.keys((await remote.get("f"))!.annotations).sort()).toEqual(["c", "p"]);
  });
});

describe("syncAll", () => {
  it("continues past a failing document", async () => {
    const local = new MemStore();
    await local.put(withAnnotation("good", "1", "a"));
    await local.put(withAnnotation("bad", "1", "a"));
    const remote: RemoteStore = {
      get: async () => undefined,
      put: async (doc) => {
        if (doc.fingerprint === "bad") throw new Error("boom");
      },
    };
    const { synced, errors } = await syncAll(local, remote);
    expect(synced).toBe(1);
    expect(errors.map((e) => e.fingerprint)).toEqual(["bad"]);
  });
});

describe("old tombstones", () => {
  it("are dropped once they are older than 90 days, and not before", async () => {
    const DAY = 24 * 3600 * 1000;
    const old = withAnnotation("fp", "gone", "a", 1_000);
    old.annotations.gone!.deleted = true;
    const recent = withAnnotation("fp", "kept", "a", 1_000 + 80 * DAY);
    recent.annotations.kept!.deleted = true;
    const doc: GlimmarkDoc = {
      ...old,
      annotations: { ...old.annotations, ...recent.annotations },
    };
    const local = new MemStore();
    const remote = new MemStore();
    local.docs.set("fp", doc);
    await syncDocument("fp", local, remote, 1_000 + 100 * DAY);
    expect(Object.keys(local.docs.get("fp")!.annotations)).toEqual(["kept"]);
    expect(Object.keys(remote.docs.get("fp")!.annotations)).toEqual(["kept"]);
  });
});
