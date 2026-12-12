import type { FolderAdapter } from "@glimmark/core";
import type { OcrEngine } from "@glimmark/viewer";

export interface PickedPdf {
  name: string;
  data: Uint8Array;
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
}

/**
 * Everything that differs between hosts. Each app shell (web, Android, Windows) provides one.
 * The sync folder is any folder the user picks: a Google Drive for desktop folder on Windows,
 * a Drive folder chosen through Android's file picker, and so on. No accounts or API keys.
 */
export interface PlatformAdapter {
  platform: "web" | "android" | "windows";
  pickPdf(): Promise<PickedPdf | undefined>;
  /** Folder support is optional: undefined when the host cannot pick folders (e.g. Firefox, Safari). */
  pickSyncFolder?(): Promise<SyncFolder | undefined>;
  restoreSyncFolder?(): Promise<SyncFolder | undefined>;
  forgetSyncFolder?(): Promise<void>;
  /**
   * Text recognition for scanned PDFs. Optional: the shared app brings a browser engine
   * (Tesseract in a Web Worker); a native shell can supply its own instead.
   */
  createOcrEngine?(): Promise<OcrEngine>;
}

/** Works in any WebView or browser. Native shells can override with a better picker. */
export function browserPickPdf(): Promise<PickedPdf | undefined> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf,.pdf";
    input.onchange = async () => {
      const file = input.files?.[0];
      resolve(
        file ? { name: file.name, data: new Uint8Array(await file.arrayBuffer()) } : undefined,
      );
    };
    input.oncancel = () => resolve(undefined);
    input.click();
  });
}
