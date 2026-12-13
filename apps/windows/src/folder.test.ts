import { describe, expect, it, vi } from "vitest";
import { createNativeFolder, createNativeFolderSupport, type FolderInfo } from "./folder";
import { fakeNative } from "./testing";

const folderInfo: FolderInfo = {
  path: "G:\\My Drive\\Glimmark",
  name: "Glimmark",
  available: true,
};

describe("native folder adapter", () => {
  it("maps list, read and write onto commands by file name", async () => {
    const files = new Map([["a.dev.glimmark.json", "{}"]]);
    const { native, calls } = fakeNative({
      folder_list: () => [...files.keys()],
      folder_read: (a) => files.get(a!.name as string) ?? null,
      folder_write: (a) => void files.set(a!.name as string, a!.content as string),
    });
    const folder = createNativeFolder(native);

    expect(await folder.list()).toEqual(["a.dev.glimmark.json"]);
    expect(await folder.read("a.dev.glimmark.json")).toBe("{}");
    expect(await folder.read("b.dev.glimmark.json")).toBeUndefined();
    await folder.write("b.dev.glimmark.json", '{"v":1}');
    expect(files.get("b.dev.glimmark.json")).toBe('{"v":1}');
    expect(calls.map((c) => c.command)).toEqual([
      "folder_list",
      "folder_read",
      "folder_read",
      "folder_write",
    ]);
  });

  it("never sends a path or an unrelated file name to the shell", async () => {
    const { native, calls } = fakeNative({
      folder_read: () => null,
      folder_write: () => undefined,
    });
    const folder = createNativeFolder(native);

    await expect(folder.read("..\\..\\secrets.txt")).rejects.toThrow();
    await expect(folder.read("C:\\Windows\\win.ini")).rejects.toThrow();
    await expect(folder.write("../evil.glimmark.json", "x")).rejects.toThrow();
    await expect(folder.write("notes.txt", "x")).rejects.toThrow();
    expect(calls).toEqual([]);
  });

  it("turns command errors into the error names the sync engine knows", async () => {
    const { native } = fakeNative({
      folder_list: () => {
        throw { code: "not-found", message: "The system cannot find the path specified." };
      },
      folder_write: () => {
        throw { code: "full", message: "There is not enough space on the disk." };
      },
      folder_read: () => {
        throw { code: "busy", message: "The process cannot access the file." };
      },
    });
    const folder = createNativeFolder(native);

    await expect(folder.list()).rejects.toMatchObject({ name: "NotFoundError" });
    await expect(folder.write("a.b.glimmark.json", "x")).rejects.toMatchObject({
      name: "QuotaExceededError",
    });
    // Never NotAllowedError: that would send the app asking for permission that does not exist.
    await expect(folder.read("a.b.glimmark.json")).rejects.toMatchObject({ name: "Error" });
  });
});

describe("native folder support", () => {
  it("picks a folder with the native dialog", async () => {
    const { native, calls } = fakeNative({ folder_pick: () => folderInfo });
    const picked = await createNativeFolderSupport(native).pickSyncFolder!();
    expect(picked?.name).toBe("Glimmark");
    expect(calls[0]?.command).toBe("folder_pick");
  });

  it("resolves to nothing when the dialog is cancelled", async () => {
    const { native } = fakeNative({ folder_pick: () => null });
    expect(await createNativeFolderSupport(native).pickSyncFolder!()).toBeUndefined();
  });

  it("restores the remembered folder without asking for permission", async () => {
    const { native } = fakeNative({ folder_current: () => folderInfo });
    const restored = await createNativeFolderSupport(native).restoreSyncFolder!();
    expect(restored?.name).toBe("Glimmark");
    expect(await restored?.state()).toBe("ready");
    expect(await restored?.requestAccess()).toBe(true);
  });

  it("restores nothing when no folder was chosen", async () => {
    const { native } = fakeNative({ folder_current: () => null });
    expect(await createNativeFolderSupport(native).restoreSyncFolder!()).toBeUndefined();
  });

  it("is ready even when the drive is not mounted, so syncing retries by itself", async () => {
    const { native } = fakeNative({ folder_current: () => ({ ...folderInfo, available: false }) });
    const restored = await createNativeFolderSupport(native).restoreSyncFolder!();
    expect(await restored?.state()).toBe("ready");
  });

  it("forgets the folder", async () => {
    const { native, calls } = fakeNative({ folder_forget: () => undefined });
    await createNativeFolderSupport(native).forgetSyncFolder!();
    expect(calls[0]?.command).toBe("folder_forget");
  });

  it("reports changes from the shell until stopped", async () => {
    const fake = fakeNative({ folder_current: () => folderInfo });
    const restored = await createNativeFolderSupport(fake.native).restoreSyncFolder!();
    const listener = vi.fn();
    const stop = restored!.onChange!(listener);
    await vi.waitFor(() => expect(fake.listenerCount("folder-changed")).toBe(1));

    fake.emit("folder-changed");
    expect(listener).toHaveBeenCalledTimes(1);

    stop();
    fake.emit("folder-changed");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("stops listening even when stopped before the shell answered", async () => {
    const fake = fakeNative({ folder_current: () => folderInfo });
    const restored = await createNativeFolderSupport(fake.native).restoreSyncFolder!();
    restored!.onChange!(vi.fn())();
    await vi.waitFor(() => expect(fake.listenerCount("folder-changed")).toBe(0));
  });
});

describe("PDF copies in the native folder", () => {
  const name = "pdf.a1b2c3.glimmark.pdf";

  it("sends a copy as raw bytes with its name in a header, and reads it back", async () => {
    const stored = new Map<string, Uint8Array>();
    const { native, calls } = fakeNative({
      folder_write_bytes: (a) =>
        void stored.set(
          decodeURIComponent(a!["x-glimmark-name"] as string),
          a!.bytes as Uint8Array,
        ),
      folder_read_bytes: (a) => (stored.get(a!.name as string) ?? new Uint8Array()).buffer,
    });
    const folder = createNativeFolder(native);
    const data = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
    await folder.writeBytes!(name, data);
    expect(calls[0]).toMatchObject({
      command: "folder_write_bytes",
      headers: { "x-glimmark-name": name },
    });
    expect(await folder.readBytes!(name)).toEqual(data);
  });

  it("reads an empty answer as 'not there yet'", async () => {
    const { native } = fakeNative({ folder_read_bytes: () => new ArrayBuffer(0) });
    expect(await createNativeFolder(native).readBytes!(name)).toBeUndefined();
  });

  it("refuses anything but a PDF copy name before calling the shell", async () => {
    const { native, calls } = fakeNative({});
    const folder = createNativeFolder(native);
    for (const bad of [
      "..\\x.glimmark.pdf",
      "holiday.pdf",
      "a.dev.glimmark.json",
      "pdf..glimmark.pdf",
    ]) {
      await expect(folder.readBytes!(bad)).rejects.toThrow();
      await expect(folder.writeBytes!(bad, new Uint8Array([1]))).rejects.toThrow();
    }
    expect(calls).toHaveLength(0);
  });
});

describe("removing PDF copies", () => {
  it("sends only copy names to the shell", async () => {
    const { native, calls } = fakeNative({ folder_remove: () => undefined });
    const folder = createNativeFolder(native);
    await folder.remove!("pdf.abc.glimmark.pdf");
    expect(calls).toEqual([{ command: "folder_remove", args: { name: "pdf.abc.glimmark.pdf" } }]);
    await expect(folder.remove!("a.dev.glimmark.json")).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });
});
