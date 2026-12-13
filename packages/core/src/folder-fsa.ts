import type { FolderAdapter } from "./folder";
import { isPdfCopyName } from "./pdfCopies";

/**
 * FolderAdapter over the browser File System Access API (Chromium on desktop, and the Tauri webview).
 * Pick the folder with `window.showDirectoryPicker()` and keep the handle in IndexedDB.
 */
export class FileSystemAccessFolder implements FolderAdapter {
  constructor(private readonly dir: FileSystemDirectoryHandle) {}

  async list(): Promise<string[]> {
    const names: string[] = [];
    for await (const [name, handle] of this.dir.entries()) {
      if (handle.kind === "file") names.push(name);
    }
    return names;
  }

  async read(name: string): Promise<string | undefined> {
    try {
      const handle = await this.dir.getFileHandle(name);
      return await (await handle.getFile()).text();
    } catch (e) {
      if ((e as DOMException).name === "NotFoundError") return undefined;
      throw e;
    }
  }

  async write(name: string, content: string): Promise<void> {
    await this.put(name, content);
  }

  async readBytes(name: string): Promise<Uint8Array | undefined> {
    try {
      const handle = await this.dir.getFileHandle(name);
      return new Uint8Array(await (await handle.getFile()).arrayBuffer());
    } catch (e) {
      if ((e as DOMException).name === "NotFoundError") return undefined;
      throw e;
    }
  }

  async writeBytes(name: string, data: Uint8Array): Promise<void> {
    await this.put(name, data as Uint8Array<ArrayBuffer>);
  }

  /** Deletes a PDF copy. Nothing else in the folder may be removed. */
  async remove(name: string): Promise<void> {
    if (!isPdfCopyName(name)) throw new TypeError(`${name} is not a Glimmark PDF copy`);
    try {
      await this.dir.removeEntry(name);
    } catch (e) {
      if ((e as DOMException).name !== "NotFoundError") throw e;
    }
  }

  private async put(name: string, content: string | Uint8Array<ArrayBuffer>): Promise<void> {
    const handle = await this.dir.getFileHandle(name, { create: true });
    const out = await handle.createWritable();
    try {
      await out.write(content);
      await out.close();
    } catch (e) {
      // Nothing half-written is kept: the old file (or no file) stays.
      await out.abort().catch(() => undefined);
      throw e;
    }
  }
}
