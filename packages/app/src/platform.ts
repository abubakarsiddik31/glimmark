import type { FolderAdapter } from "@glimmark/core";
import type { OcrEngine } from "@glimmark/viewer";

/**
 * A file the reader chose. Its bytes are read on demand, so several large files can be added one
 * at a time instead of all being held in memory at once.
 */
export interface PickedPdf {
  name: string;
  /** Size in bytes, known before reading. */
  size: number;
  read(): Promise<Uint8Array>;
}

/** A sync folder the user chose, possibly restored from an earlier session. */
export interface SyncFolder {
  /** Display name of the folder, e.g. "Glimmark". */
  name: string;
  folder: FolderAdapter;
  /** `needs-permission` after a restart: the browser wants a click before it allows access again. */
  state(): Promise<"ready" | "needs-permission">;
  /** Must be called from a click or tap. Resolves true when access is granted. */
  requestAccess(): Promise<boolean>;
  /**
   * Optional: hosts that can see the folder change on disk (another device's file just arrived)
   * call `listener` so the app syncs at once instead of at the next periodic sync.
   * Returns a function that stops listening.
   */
  onChange?(listener: () => void): () => void;
}

/**
 * Where files the reader produces go: a PDF saved with its marks, the original, a Markdown list
 * of highlights, a print job. Optional: without it the browser's own save dialog, downloads and
 * print dialog are used, which a native shell may not have.
 */
export interface ExportHandler {
  /** Let the reader choose where to save. Resolves false when they cancel. */
  save(bytes: Uint8Array, filename: string, type: string): Promise<boolean>;
  /** Print a PDF. Falls back to the browser's print dialog when absent. */
  print?(bytes: Uint8Array): Promise<void>;
}

/**
 * Everything that differs between hosts. Each app shell (web, Android, desktop) provides one.
 * The sync folder is any folder the user picks: a Google Drive for desktop folder on Windows or macOS,
 * a Drive folder chosen through Android's file picker, and so on. No accounts or API keys.
 */
export interface PlatformAdapter {
  platform: "web" | "android" | "windows" | "macos";
  /** Lets the reader choose one or more PDFs. Resolves to an empty list when they cancel. */
  pickPdfs(): Promise<PickedPdf[]>;
  /**
   * Files the system hands to the app ("Open with Glimmark"). Returns a function that stops
   * listening. Optional: hosts without such a hook simply never receive any.
   */
  onOpenFiles?(handler: (files: PickedPdf[]) => void): () => void;
  /** Folder support is optional: undefined when the host cannot pick folders (e.g. Firefox, Safari). */
  pickSyncFolder?(): Promise<SyncFolder | undefined>;
  restoreSyncFolder?(): Promise<SyncFolder | undefined>;
  forgetSyncFolder?(): Promise<void>;
  /**
   * Text recognition for scanned PDFs. Optional: the shared app brings a browser engine
   * (Tesseract in a Web Worker); a native shell can supply its own instead.
   */
  createOcrEngine?(): Promise<OcrEngine>;
  /** Native save and print. Optional; see `ExportHandler`. */
  exporter?: ExportHandler;
}

/** Wrap a browser `File` as a `PickedPdf`. */
export function pickedFromFile(file: File): PickedPdf {
  return {
    name: file.name,
    size: file.size,
    read: async () => new Uint8Array(await file.arrayBuffer()),
  };
}

/** True for files that are meant to be PDFs, going by their type or extension. */
export function isPdfFile(file: Pick<File, "name" | "type">): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

/** Works in any WebView or browser. Native shells can override with a better picker. */
export function browserPickPdfs(): Promise<PickedPdf[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = "application/pdf,.pdf";
    input.hidden = true;
    // Kept in the page until it answers: some browsers drop a detached input before it reports.
    document.body.append(input);
    const finish = (files: PickedPdf[]) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener("change", () => finish(Array.from(input.files ?? [], pickedFromFile)));
    input.addEventListener("cancel", () => finish([]));
    input.click();
  });
}
