import type { FolderAdapter } from "./folder";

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
    const handle = await this.dir.getFileHandle(name, { create: true });
    const out = await handle.createWritable();
    await out.write(content);
    await out.close();
  }
}
