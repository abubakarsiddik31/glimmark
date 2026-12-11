export interface PickedPdf {
  name: string;
  data: Uint8Array;
}

/**
 * Everything that differs between hosts. Each app shell (web, Android, Windows) provides one.
 * Later milestones add sign-in, secure token storage and background sync hooks here.
 */
export interface PlatformAdapter {
  platform: "web" | "android" | "windows";
  pickPdf(): Promise<PickedPdf | undefined>;
}

/** Works in any WebView or browser. Native shells can override with a better picker. */
export function browserPickPdf(): Promise<PickedPdf | undefined> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf,.pdf";
    input.onchange = async () => {
      const file = input.files?.[0];
      resolve(file ? { name: file.name, data: new Uint8Array(await file.arrayBuffer()) } : undefined);
    };
    input.oncancel = () => resolve(undefined);
    input.click();
  });
}
