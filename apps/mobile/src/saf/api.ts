import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";

/** A file inside the sync folder, as the document provider reports it. */
export interface SafFile {
  /** The provider's document id; reading by id skips a lookup by name. */
  id: string;
  name: string;
  /** Bytes, or -1 when the provider does not say. */
  size: number;
  /** Milliseconds since the epoch, or 0 when unknown. */
  lastModified: number;
}

/** A PDF the reader chose, or that another app opened with Glimmark. */
export interface NativePdf {
  /** A `content://` URI. */
  uri: string;
  name: string;
  /** Bytes, or -1 when the provider does not say. */
  size: number;
  mimeType?: string;
}

/**
 * The native side of the Android shell (`GlimmarkSafPlugin.kt`): Storage Access Framework access
 * to a folder the reader picked, a multi-select PDF picker, chunked file reads, and the events for
 * "Open with Glimmark". Failures reject with a `code`, see `SafErrorCode`.
 */
export interface GlimmarkSafPlugin {
  /** Asks for a folder and keeps access to it across restarts. `uri` is missing if they cancel. */
  pickDirectory(options?: { initialUri?: string }): Promise<{ uri?: string; name?: string }>;
  /** True while Android still holds read and write access for this tree URI. */
  checkPermission(options: { uri: string }): Promise<{ granted: boolean }>;
  /** Gives up access to a tree URI, so the app's small quota of folders is not used up. */
  releasePermission(options: { uri: string }): Promise<void>;
  /** Files (not subfolders) of the folder. */
  listFiles(options: { uri: string }): Promise<{ files: SafFile[] }>;
  /** Text of a file found by `id` or `name`. `exists` is false when there is no such file. */
  readFile(options: {
    uri: string;
    id?: string;
    name?: string;
  }): Promise<{ exists: boolean; content?: string }>;
  /** Creates the file or replaces its content in full. */
  writeFile(options: { uri: string; name: string; content: string }): Promise<{ id: string }>;
  /**
   * Opens a file in the folder (a copy of a PDF) for `readStream`. `handle` is missing when there is
   * no such file, or the provider cannot fetch it right now.
   */
  openFolderStream(options: {
    uri: string;
    id?: string;
    name?: string;
  }): Promise<{ handle?: string; size: number }>;
  /** Deletes a PDF copy in the folder by name. The native side refuses any other name. */
  deleteFolderFile(options: { uri: string; name: string }): Promise<void>;
  /** Starts writing a file in the folder piece by piece, with `writeOutput` and `finishOutput`. */
  beginFolderWrite(options: {
    uri: string;
    name: string;
    mimeType: string;
  }): Promise<{ handle: string }>;
  /** The system picker, several PDFs at once. Empty when they cancel. */
  pickPdfs(): Promise<{ files: NativePdf[] }>;
  /** Streamed reads, for providers or files the fast path cannot open. */
  openStream(options: { uri: string }): Promise<{ handle: string; size: number }>;
  /** The next piece of an open stream as base64. `eof` is true when nothing is left. */
  readStream(options: { handle: string; length: number }): Promise<{ data: string; eof: boolean }>;
  closeStream(options: { handle: string }): Promise<void>;
  /** The system "save as" dialog. `handle` is missing if they cancel. */
  beginSave(options: { filename: string; type: string }): Promise<{ handle?: string }>;
  /** Starts a print job; the bytes written to `handle` are printed on `finishOutput`. */
  beginPrint(options: { title: string }): Promise<{ handle: string }>;
  /** Appends base64 data to a save or print started with `beginSave` or `beginPrint`. */
  writeOutput(options: { handle: string; data: string }): Promise<void>;
  /** Completes the save (or starts the print). A provider reports a failed upload here. */
  finishOutput(options: { handle: string }): Promise<void>;
  /** Gives up: closes and removes what was written so far. */
  abortOutput(options: { handle: string }): Promise<void>;
  /** Starts `folderChanged` events for this folder, when its provider reports changes. */
  watchFolder(options: { uri: string }): Promise<void>;
  unwatchFolder(): Promise<void>;
  /** PDFs opened with Glimmark from another app. Events before the first listener are kept. */
  addListener(
    eventName: "openFiles",
    listener: (event: { files: NativePdf[] }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "folderChanged",
    listener: (event: { uri: string }) => void,
  ): Promise<PluginListenerHandle>;
}

export const GlimmarkSaf = registerPlugin<GlimmarkSafPlugin>("GlimmarkSaf");
