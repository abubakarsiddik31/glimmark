import type { FolderAdapter } from "@glimmark/core";

export interface PickedPdf {
  name: string;
  data: Uint8Array;
}

export interface PickedFolder {
  /** Display name of the folder, e.g. "Glimmark". */
  name: string;
  folder: FolderAdapter;
}

/**
 * Everything that differs between hosts. Each app shell (web, Android, Windows) provides one.
 * The sync folder is any folder the user picks: a Google Drive for desktop folder on Windows,
 * a Drive folder chosen through Android's file picker, and so on. No accounts or API keys.
 */
export interface PlatformAdapter {
  platform: "web" | "android" | "windows";
  pickPdf(): Promise<PickedPdf | undefined>;
  /** Undefined when the host cannot pick folders (e.g. Firefox, Safari). */
  pickSyncFolder?(): Promise<PickedFolder | undefined>;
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
