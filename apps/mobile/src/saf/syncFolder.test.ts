import type { PickedPdf } from "@glimmark/app";
import { describe, expect, it, vi } from "vitest";
import type { NativePdf } from "./api";
import { FakeSaf } from "./fakePlugin";
import { createOpenFilesHub } from "./openFiles";
import { toPickedPdf } from "./pdfFiles";
import {
  SAVED_FOLDER_KEY,
  createAndroidFolderSupport,
  parseSavedFolder,
  type KeyValueStore,
} from "./syncFolder";

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => void data.set(key, value),
    remove: async (key) => void data.delete(key),
  };
}

function setup() {
  const plugin = new FakeSaf();
  const store = memoryStore();
  const support = createAndroidFolderSupport({ plugin, store });
  return { plugin, store, support };
}

describe("choosing the sync folder", () => {
  it("remembers the picked folder and returns an adapter for it", async () => {
    const { plugin, store, support } = setup();
    const folder = await support.pickSyncFolder!();
    expect(folder?.name).toBe("Glimmark");
    expect(JSON.parse(store.data.get(SAVED_FOLDER_KEY)!)).toEqual({
      uri: "content://tree/1",
      name: "Glimmark",
    });
    plugin.seed("a.d1.glimmark.json", "{}");
    expect(await folder!.folder.list()).toEqual(["a.d1.glimmark.json"]);
  });

  it("returns undefined and keeps the old folder when they cancel", async () => {
    const { plugin, store, support } = setup();
    plugin.picked = {};
    expect(await support.pickSyncFolder!()).toBeUndefined();
    expect(store.data.size).toBe(0);
  });

  it("falls back to a name made from the URI", async () => {
    const { plugin, support } = setup();
    plugin.picked = { uri: "content://x/tree/primary%3ABooks" };
    expect((await support.pickSyncFolder!())?.name).toBe("Books");
  });

  it("gives the previous folder's access back when another one is chosen", async () => {
    const { plugin, support } = setup();
    await support.pickSyncFolder!();
    plugin.picked = { uri: "content://tree/2", name: "Other" };
    await support.pickSyncFolder!();
    expect(plugin.released).toEqual(["content://tree/1"]);
  });

  it("keeps the grant when the same folder is chosen again", async () => {
    const { plugin, support } = setup();
    await support.pickSyncFolder!();
    await support.pickSyncFolder!();
    expect(plugin.released).toEqual([]);
  });

  it("opens the picker near the folder used before", async () => {
    const { plugin, support } = setup();
    await support.pickSyncFolder!();
    await support.pickSyncFolder!();
    expect(plugin.calls.filter((c) => c.startsWith("pickDirectory"))).toEqual([
      "pickDirectory:",
      "pickDirectory:content://tree/1",
    ]);
  });
});

describe("restoring the sync folder", () => {
  it("restores nothing when no folder was chosen", async () => {
    expect(await setup().support.restoreSyncFolder!()).toBeUndefined();
  });

  it("restores the folder after a restart and reports it ready", async () => {
    const first = setup();
    await first.support.pickSyncFolder!();
    const second = createAndroidFolderSupport({ plugin: first.plugin, store: first.store });
    const folder = await second.restoreSyncFolder!();
    expect(folder?.name).toBe("Glimmark");
    expect(await folder!.state()).toBe("ready");
  });

  it("maps a lost permission to needs-permission", async () => {
    const { plugin, support } = setup();
    const folder = (await support.pickSyncFolder!())!;
    plugin.granted = false;
    expect(await folder.state()).toBe("needs-permission");
  });

  it("maps a failing permission check to needs-permission", async () => {
    const { plugin, support } = setup();
    const folder = (await support.pickSyncFolder!())!;
    plugin.failNext = { code: "UNKNOWN", message: "boom" };
    expect(await folder.state()).toBe("needs-permission");
  });

  it("asks again through the picker, starting at the old folder", async () => {
    const { plugin, support } = setup();
    const folder = (await support.pickSyncFolder!())!;
    plugin.granted = false;
    expect(await folder.requestAccess()).toBe(true);
    expect(plugin.calls.at(-1)).toBe("pickDirectory:content://tree/1");
  });

  it("returns false when they cancel the re-grant", async () => {
    const { plugin, support } = setup();
    const folder = (await support.pickSyncFolder!())!;
    plugin.picked = {};
    expect(await folder.requestAccess()).toBe(false);
  });

  it("switches to another folder chosen in the re-grant and saves it", async () => {
    const { plugin, store, support } = setup();
    const folder = (await support.pickSyncFolder!())!;
    plugin.picked = { uri: "content://tree/2", name: "Other" };
    expect(await folder.requestAccess()).toBe(true);
    expect(folder.name).toBe("Other");
    expect(plugin.released).toContain("content://tree/1");
    expect(JSON.parse(store.data.get(SAVED_FOLDER_KEY)!).uri).toBe("content://tree/2");
  });
});

describe("forgetting the sync folder", () => {
  it("clears the saved folder and releases its access", async () => {
    const { plugin, store, support } = setup();
    await support.pickSyncFolder!();
    await support.forgetSyncFolder!();
    expect(store.data.size).toBe(0);
    expect(plugin.released).toEqual(["content://tree/1"]);
    expect(await support.restoreSyncFolder!()).toBeUndefined();
  });

  it("is harmless when there is nothing to forget", async () => {
    await expect(setup().support.forgetSyncFolder!()).resolves.toBeUndefined();
  });
});

describe("parseSavedFolder", () => {
  it.each([null, "", "nope", "{}", '{"uri":"file:///sdcard"}', '{"uri":5}'])(
    "rejects %j",
    (text) => {
      expect(parseSavedFolder(text)).toBeUndefined();
    },
  );
});

describe("open with Glimmark", () => {
  const pdf = (name: string, uri = `content://f/${name}`) => ({
    uri,
    name,
    size: 4,
    mimeType: "application/pdf",
  });
  const convert = (files: NativePdf[]) =>
    files.map((f) => toPickedPdf(f, { plugin: new FakeSaf() }));

  it("delivers files that arrive while the app listens, including when it is already running", () => {
    const plugin = new FakeSaf();
    const subscribe = createOpenFilesHub(plugin, convert);
    const handler = vi.fn<(files: PickedPdf[]) => void>();
    subscribe(handler);
    plugin.emit([pdf("a.pdf")]);
    plugin.emit([pdf("b.pdf")]);
    expect(handler.mock.calls.map(([files]) => files.map((f) => f.name))).toEqual([
      ["a.pdf"],
      ["b.pdf"],
    ]);
  });

  it("holds files from a cold start until the app subscribes", () => {
    const plugin = new FakeSaf();
    const subscribe = createOpenFilesHub(plugin, convert);
    plugin.emit([pdf("a.pdf")]);
    plugin.emit([pdf("b.pdf")]);
    const handler = vi.fn<(files: PickedPdf[]) => void>();
    subscribe(handler);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler.mock.calls[0]![0].map((f) => f.name)).toEqual(["a.pdf", "b.pdf"]);
  });

  it("keeps files while the app is between subscriptions, and stops after unsubscribing", () => {
    const plugin = new FakeSaf();
    const subscribe = createOpenFilesHub(plugin, convert);
    const first = vi.fn();
    const stop = subscribe(first);
    stop();
    plugin.emit([pdf("a.pdf")]);
    expect(first).not.toHaveBeenCalled();
    const second = vi.fn<(files: PickedPdf[]) => void>();
    subscribe(second);
    expect(second.mock.calls[0]![0].map((f) => f.name)).toEqual(["a.pdf"]);
  });

  it("ignores an empty delivery", () => {
    const plugin = new FakeSaf();
    const subscribe = createOpenFilesHub(plugin, convert);
    const handler = vi.fn();
    subscribe(handler);
    plugin.emit([]);
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("watching the sync folder", () => {
  it("starts watching with the first listener and stops with the last", async () => {
    const { plugin, support } = setup();
    const folder = (await support.pickSyncFolder!())!;
    const stopA = folder.onChange!(() => undefined);
    const stopB = folder.onChange!(() => undefined);
    await Promise.resolve();
    expect(plugin.watching).toEqual(["content://tree/1"]);
    expect(plugin.folderListeners).toHaveLength(1);
    stopA();
    expect(plugin.watching).toHaveLength(1);
    stopB();
    await vi.waitFor(() => expect(plugin.watching).toEqual([]));
    await vi.waitFor(() => expect(plugin.folderListeners).toHaveLength(0));
  });

  it("tells listeners about another device's change, after the app has been idle", async () => {
    vi.useFakeTimers();
    try {
      const { plugin, support } = setup();
      const folder = (await support.pickSyncFolder!())!;
      const listener = vi.fn();
      folder.onChange!(listener);
      await Promise.resolve();
      vi.advanceTimersByTime(60_000);
      plugin.emitFolderChanged();
      vi.advanceTimersByTime(2000);
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("ignores changes that follow the app's own listing", async () => {
    vi.useFakeTimers();
    try {
      const { plugin, support } = setup();
      const folder = (await support.pickSyncFolder!())!;
      const listener = vi.fn();
      folder.onChange!(listener);
      await Promise.resolve();
      await folder.folder.list();
      plugin.emitFolderChanged();
      vi.advanceTimersByTime(30_000);
      expect(listener).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
