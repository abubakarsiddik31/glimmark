import type { PickedPdf } from "@glimmark/app";
import { describe, expect, it, vi } from "vitest";
import { createOpenFilesHub, pickPdfs, pickedFromInfo, receiveLaunchedFiles } from "./pdfs";
import { fakeNative } from "./testing";

const info = { path: "C:\\papers\\a.pdf", name: "a.pdf", size: 4 };
const bytes = new Uint8Array([37, 80, 68, 70]);

describe("native PDFs", () => {
  it("opens the native dialog and reads the bytes only when asked", async () => {
    const { native, calls } = fakeNative({
      pdf_pick: () => [info],
      pdf_read: () => bytes.buffer,
    });
    const [pdf] = await pickPdfs(native);
    expect(pdf).toMatchObject({ name: "a.pdf", size: 4 });
    expect(calls.map((c) => c.command)).toEqual(["pdf_pick"]);

    expect(await pdf!.read()).toEqual(bytes);
    expect(calls[1]).toMatchObject({ command: "pdf_read", args: { path: info.path } });
  });

  it("lets several files be picked and none when cancelled", async () => {
    const two = fakeNative({ pdf_pick: () => [info, { ...info, name: "b.pdf" }] });
    expect((await pickPdfs(two.native)).map((p) => p.name)).toEqual(["a.pdf", "b.pdf"]);
    const none = fakeNative({ pdf_pick: () => [] });
    expect(await pickPdfs(none.native)).toEqual([]);
  });

  it("reports a refused read as an error", async () => {
    const { native } = fakeNative({
      pdf_read: () => {
        throw { code: "not-allowed", message: "That file was not opened through Glimmark" };
      },
    });
    await expect(pickedFromInfo(native, info).read()).rejects.toThrow(/not opened through/);
  });
});

describe("open files hub", () => {
  const pdf = (name: string): PickedPdf => ({ name, size: 1, read: async () => new Uint8Array() });

  it("holds files until the app listens, then hands them over once", () => {
    const hub = createOpenFilesHub();
    hub.deliver([pdf("early.pdf")]);
    const first = vi.fn();
    hub.onOpenFiles(first);
    expect(first).toHaveBeenCalledTimes(1);
    expect(first.mock.calls[0]![0].map((f: PickedPdf) => f.name)).toEqual(["early.pdf"]);

    const second = vi.fn();
    hub.onOpenFiles(second);
    expect(second).not.toHaveBeenCalled();
  });

  it("delivers live files to listeners and stops after they unsubscribe", () => {
    const hub = createOpenFilesHub();
    const listener = vi.fn();
    const stop = hub.onOpenFiles(listener);
    hub.deliver([pdf("a.pdf")]);
    expect(listener).toHaveBeenCalledTimes(1);

    stop();
    hub.deliver([pdf("b.pdf")]);
    expect(listener).toHaveBeenCalledTimes(1);

    // With nobody listening again, the file waits for the next listener.
    const next = vi.fn();
    hub.onOpenFiles(next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("ignores empty deliveries", () => {
    const hub = createOpenFilesHub();
    const listener = vi.fn();
    hub.onOpenFiles(listener);
    hub.deliver([]);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("files from the command line", () => {
  it("delivers what came with the launch", async () => {
    const { native } = fakeNative({ pdf_pending: () => [info] });
    const hub = createOpenFilesHub();
    await receiveLaunchedFiles(native, hub);
    const listener = vi.fn();
    hub.onOpenFiles(listener);
    expect(listener.mock.calls[0]![0][0]).toMatchObject({ name: "a.pdf" });
  });

  it("delivers files from a second instance when the shell says so", async () => {
    let pending: unknown[] = [];
    const fake = fakeNative({
      pdf_pending: () => {
        const out = pending;
        pending = [];
        return out;
      },
    });
    const hub = createOpenFilesHub();
    const listener = vi.fn();
    hub.onOpenFiles(listener);
    const stop = await receiveLaunchedFiles(fake.native, hub);
    expect(listener).not.toHaveBeenCalled();

    pending = [info];
    fake.emit("open-files");
    await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(1));

    stop();
    expect(fake.listenerCount("open-files")).toBe(0);
  });

  it("copes with a shell that has nothing waiting", async () => {
    const { native } = fakeNative({
      pdf_pending: () => {
        throw new Error("closing");
      },
    });
    await expect(receiveLaunchedFiles(native, createOpenFilesHub())).resolves.toBeTypeOf(
      "function",
    );
  });
});
