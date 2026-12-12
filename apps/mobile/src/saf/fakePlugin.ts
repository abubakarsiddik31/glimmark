import type { GlimmarkSafPlugin, NativePdf, SafFile } from "./api";

/**
 * An in-memory stand-in for the native plugin, used by the tests. It behaves like a document
 * provider: ids are opaque, names may repeat, and calls are counted.
 */
export class FakeSaf implements GlimmarkSafPlugin {
  files = new Map<string, { file: SafFile; content: string }>();
  calls: string[] = [];
  granted = true;
  picked: { uri?: string; name?: string } = { uri: "content://tree/1", name: "Glimmark" };
  pdfs: NativePdf[] = [];
  /** Raw bytes per URI, served by `openStream`. */
  streams = new Map<string, Uint8Array>();
  private open = new Map<string, { bytes: Uint8Array; at: number }>();
  private nextId = 1;
  listeners: ((event: { files: NativePdf[] }) => void)[] = [];
  folderListeners: ((event: { uri: string }) => void)[] = [];
  /** What the exporter wrote, by handle. */
  saves = new Map<string, Uint8Array[]>();
  finished: string[] = [];
  aborted: string[] = [];
  /** The handle the save dialog answers with; undefined means the reader cancelled. */
  saveHandle: string | undefined = "save-1";
  watching: string[] = [];
  failNext: unknown;
  released: string[] = [];

  private maybeFail() {
    if (this.failNext !== undefined) {
      const error = this.failNext;
      this.failNext = undefined;
      throw error;
    }
  }

  seed(name: string, content: string, lastModified = 1): string {
    const id = `doc${this.nextId++}`;
    this.files.set(id, { file: { id, name, size: content.length, lastModified }, content });
    return id;
  }

  async pickDirectory(options?: { initialUri?: string }) {
    this.calls.push(`pickDirectory:${options?.initialUri ?? ""}`);
    this.maybeFail();
    return this.picked;
  }
  async checkPermission({ uri }: { uri: string }) {
    this.calls.push(`checkPermission:${uri}`);
    this.maybeFail();
    return { granted: this.granted };
  }
  async releasePermission({ uri }: { uri: string }) {
    this.calls.push(`releasePermission:${uri}`);
    this.released.push(uri);
  }
  async listFiles() {
    this.calls.push("listFiles");
    this.maybeFail();
    return { files: [...this.files.values()].map((entry) => entry.file) };
  }
  async readFile({ id, name }: { uri: string; id?: string; name?: string }) {
    this.calls.push(`readFile:${id ?? name}`);
    this.maybeFail();
    const hit = id
      ? this.files.get(id)
      : [...this.files.values()].find((entry) => entry.file.name === name);
    return hit ? { exists: true, content: hit.content } : { exists: false };
  }
  async writeFile({ name, content }: { uri: string; name: string; content: string }) {
    this.calls.push(`writeFile:${name}`);
    this.maybeFail();
    const existing = [...this.files.values()].find((entry) => entry.file.name === name);
    if (existing) {
      existing.content = content;
      existing.file.size = content.length;
      return { id: existing.file.id };
    }
    return { id: this.seed(name, content) };
  }
  async pickPdfs() {
    this.calls.push("pickPdfs");
    return { files: this.pdfs };
  }
  async openStream({ uri }: { uri: string }) {
    this.calls.push(`openStream:${uri}`);
    this.maybeFail();
    const bytes = this.streams.get(uri);
    if (!bytes) throw { code: "NOT_FOUND", message: "No such file" };
    const handle = `h${this.nextId++}`;
    this.open.set(handle, { bytes, at: 0 });
    return { handle, size: bytes.length };
  }
  async readStream({ handle, length }: { handle: string; length: number }) {
    this.calls.push(`readStream:${length}`);
    const stream = this.open.get(handle);
    if (!stream) throw { code: "NOT_FOUND", message: "Closed" };
    const piece = stream.bytes.slice(stream.at, stream.at + length);
    stream.at += piece.length;
    return {
      data: btoa(String.fromCharCode(...piece)),
      eof: stream.at >= stream.bytes.length,
    };
  }
  async closeStream({ handle }: { handle: string }) {
    this.calls.push("closeStream");
    this.open.delete(handle);
  }
  openStreams(): number {
    return this.open.size;
  }
  async beginSave(options: { filename: string; type: string }) {
    this.calls.push(`beginSave:${options.filename}:${options.type}`);
    this.maybeFail();
    if (this.saveHandle) this.saves.set(this.saveHandle, []);
    return this.saveHandle ? { handle: this.saveHandle } : {};
  }
  async beginPrint(options: { title: string }) {
    this.calls.push(`beginPrint:${options.title}`);
    this.saves.set("print-1", []);
    return { handle: "print-1" };
  }
  async writeOutput({ handle, data }: { handle: string; data: string }) {
    this.calls.push("writeOutput");
    this.maybeFail();
    this.saves.get(handle)?.push(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
  }
  async finishOutput({ handle }: { handle: string }) {
    this.calls.push("finishOutput");
    this.finished.push(handle);
  }
  async abortOutput({ handle }: { handle: string }) {
    this.calls.push("abortOutput");
    this.aborted.push(handle);
  }
  async watchFolder({ uri }: { uri: string }) {
    this.calls.push("watchFolder");
    this.watching.push(uri);
  }
  async unwatchFolder() {
    this.calls.push("unwatchFolder");
    this.watching = [];
  }
  async addListener(
    eventName: "openFiles" | "folderChanged",
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    listener: (event: any) => void,
  ): Promise<{ remove: () => Promise<void> }> {
    if (eventName === "openFiles") {
      this.listeners.push(listener);
      return {
        remove: async () => {
          this.listeners = this.listeners.filter((l) => l !== listener);
        },
      };
    }
    this.folderListeners.push(listener);
    return {
      remove: async () => {
        this.folderListeners = this.folderListeners.filter((l) => l !== listener);
      },
    };
  }
  emitFolderChanged() {
    for (const listener of this.folderListeners) listener({ uri: "content://tree/1" });
  }
  emit(files: NativePdf[]) {
    for (const listener of this.listeners) listener({ files });
  }
}
