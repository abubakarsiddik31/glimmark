import type { FolderAdapter } from "@glimmark/core";
import type { GlimmarkSafPlugin, SafFile } from "./api";
import { CHUNK_BYTES } from "./base64";
import { SafError, toSafError } from "./errors";
import { pump } from "./exporter";
import { PDF_MIME, assertFolderFileName } from "./names";
import { drainStream } from "./pdfFiles";

type FolderPlugin = Pick<GlimmarkSafPlugin, "listFiles" | "readFile" | "writeFile"> &
  Partial<
    Pick<
      GlimmarkSafPlugin,
      | "openFolderStream"
      | "readStream"
      | "closeStream"
      | "beginFolderWrite"
      | "writeOutput"
      | "finishOutput"
      | "abortOutput"
      | "deleteFolderFile"
    >
  >;

/**
 * Largest PDF copy moved through the bridge. Every byte crosses as base64 and the whole PDF sits in
 * the WebView's memory, so phones get a lower limit than the 200 MB the other hosts allow.
 */
export const ANDROID_MAX_PDF_BYTES = 100 * 1024 * 1024;

export interface SafFolderOptions {
  /** How long a listing is reused. One sync reads the folder once per document. Default 4 s. */
  listTtlMs?: number;
  now?: () => number;
}

interface Listing {
  at: number;
  /** By name. If a provider lists two files with one name (Drive allows it), the newest wins. */
  byName: Map<string, SafFile>;
}

/**
 * A `FolderAdapter` over a folder picked through Android's Storage Access Framework.
 *
 * Each document provider is its own program, and Google Drive's is slow and odd: a listing can take
 * seconds, two files may share a name, and a file may exist only in the cloud until it is opened.
 * So this adapter lists a folder once and reuses the answer for a few seconds (a sync asks for it
 * once per document), reads by the provider's document id, and always looks the name up afresh
 * before it writes, so a write replaces the file instead of making a second one. Sync services make
 * "conflicted copies" only when two devices write one file, and every device here writes only its
 * own `<fingerprint>.<deviceId>.glimmark.json` files.
 */
export class SafFolder implements FolderAdapter {
  private listing: Listing | undefined;
  private lastActivity = Number.NEGATIVE_INFINITY;
  private pending: Promise<Listing> | undefined;
  private readonly ttl: number;
  private readonly now: () => number;

  /** `treeUri` is read on every call, so the folder can be swapped after it is chosen again. */
  constructor(
    private readonly plugin: FolderPlugin,
    private readonly treeUri: () => string,
    options: SafFolderOptions = {},
  ) {
    this.ttl = options.listTtlMs ?? 4000;
    this.now = options.now ?? Date.now;
    const p = plugin;
    if (p.openFolderStream && p.readStream && p.closeStream) {
      const streams = {
        openFolderStream: p.openFolderStream.bind(p),
        readStream: p.readStream.bind(p),
        closeStream: p.closeStream.bind(p),
      };
      this.readBytes = (name) => this.readBinary(streams, name);
    }
    if (p.beginFolderWrite && p.writeOutput && p.finishOutput && p.abortOutput) {
      const outputs = {
        beginFolderWrite: p.beginFolderWrite.bind(p),
        writeOutput: p.writeOutput.bind(p),
        finishOutput: p.finishOutput.bind(p),
        abortOutput: p.abortOutput.bind(p),
      };
      this.writeBytes = (name, data) => this.writeBinary(outputs, name, data);
    }
    if (p.deleteFolderFile) {
      const remove = p.deleteFolderFile.bind(p);
      this.remove = async (name) => {
        if (!/^pdf\.[A-Za-z0-9_-]{1,128}\.glimmark\.pdf$/.test(name)) {
          throw new SafError("INVALID_NAME", `"${name}" is not a Glimmark PDF copy.`);
        }
        try {
          this.lastActivity = this.now();
          await remove({ uri: this.treeUri(), name });
        } catch (error) {
          throw toSafError(error);
        } finally {
          this.lastActivity = this.now();
          this.invalidate();
        }
      };
    }
  }

  /** Binary files (copies of PDFs), when the plugin can stream them. Undefined otherwise. */
  readonly readBytes?: (name: string) => Promise<Uint8Array | undefined>;
  readonly writeBytes?: (name: string, data: Uint8Array) => Promise<void>;
  readonly remove?: (name: string) => Promise<void>;
  readonly maxBinaryBytes = ANDROID_MAX_PDF_BYTES;

  /** Milliseconds since this adapter last talked to the folder. */
  sinceActivity(): number {
    return this.now() - this.lastActivity;
  }

  /** Forget the cached listing, e.g. after the folder changed. */
  invalidate(): void {
    this.listing = undefined;
    this.pending = undefined;
  }

  private async fetchListing(): Promise<Listing> {
    this.lastActivity = this.now();
    try {
      const { files } = await this.plugin.listFiles({ uri: this.treeUri() });
      const byName = new Map<string, SafFile>();
      for (const file of files) {
        const known = byName.get(file.name);
        if (!known || file.lastModified >= known.lastModified) byName.set(file.name, file);
      }
      return { at: this.now(), byName };
    } catch (error) {
      throw toSafError(error);
    } finally {
      this.lastActivity = this.now();
    }
  }

  /** The current listing: cached, or in flight (shared between callers), or fetched. */
  private async current(force = false): Promise<Listing> {
    if (!force && this.listing && this.now() - this.listing.at < this.ttl) return this.listing;
    if (!force && this.pending) return this.pending;
    const pending = this.fetchListing();
    this.pending = pending;
    try {
      const listing = await pending;
      // Only keep it if nothing invalidated the folder while it loaded.
      if (this.pending === pending) this.listing = listing;
      return listing;
    } finally {
      if (this.pending === pending) this.pending = undefined;
    }
  }

  async list(): Promise<string[]> {
    return [...(await this.current()).byName.keys()];
  }

  async read(name: string): Promise<string | undefined> {
    // Try the cached listing first. If the file is missing from it, or its id has gone stale (the
    // provider replaced the file), look again once with a fresh listing before saying "not there".
    for (const fresh of [false, true]) {
      const file = (await this.current(fresh)).byName.get(name);
      if (!file) continue;
      try {
        this.lastActivity = this.now();
        const result = await this.plugin.readFile({ uri: this.treeUri(), id: file.id });
        if (result.exists) return result.content ?? "";
      } catch (error) {
        throw toSafError(error);
      } finally {
        this.lastActivity = this.now();
      }
    }
    return undefined;
  }

  /** Reads a copy of a PDF in pieces, by the provider's id, looking again once if the id is stale. */
  private async readBinary(
    plugin: Pick<GlimmarkSafPlugin, "openFolderStream" | "readStream" | "closeStream">,
    name: string,
  ): Promise<Uint8Array | undefined> {
    for (const fresh of [false, true]) {
      const file = (await this.current(fresh)).byName.get(name);
      if (!file) continue;
      try {
        this.lastActivity = this.now();
        const { handle } = await plugin.openFolderStream({ uri: this.treeUri(), id: file.id });
        if (handle) return await drainStream(plugin, handle, CHUNK_BYTES);
      } catch (error) {
        throw toSafError(error);
      } finally {
        this.lastActivity = this.now();
      }
    }
    return undefined;
  }

  /** Writes a copy of a PDF in pieces. A failed write removes what was written so far. */
  private async writeBinary(
    plugin: Pick<
      GlimmarkSafPlugin,
      "beginFolderWrite" | "writeOutput" | "finishOutput" | "abortOutput"
    >,
    name: string,
    data: Uint8Array,
  ): Promise<void> {
    assertFolderFileName(name);
    try {
      this.lastActivity = this.now();
      const { handle } = await plugin
        .beginFolderWrite({ uri: this.treeUri(), name, mimeType: PDF_MIME })
        .catch((error: unknown) => {
          throw toSafError(error);
        });
      await pump(plugin, handle, data, CHUNK_BYTES);
    } finally {
      this.lastActivity = this.now();
      this.invalidate();
    }
  }

  async write(name: string, content: string): Promise<void> {
    assertFolderFileName(name);
    try {
      this.lastActivity = this.now();
      await this.plugin.writeFile({ uri: this.treeUri(), name, content });
    } catch (error) {
      throw toSafError(error);
    } finally {
      this.lastActivity = this.now();
      this.invalidate();
    }
  }
}
