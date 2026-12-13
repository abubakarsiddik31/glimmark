import { describe, expect, it } from "vitest";
import { createOpenFilesHub } from "./pdfs";
import { createDesktopPlatform, desktopOs } from "./platform";
import { fakeNative } from "./testing";

describe("desktop platform adapter", () => {
  it("offers everything the Windows shell can do", () => {
    const platform = createDesktopPlatform(fakeNative().native, createOpenFilesHub());
    expect(platform.platform).toBe("windows");
    expect(platform.pickPdfs).toBeTypeOf("function");
    expect(platform.onOpenFiles).toBeTypeOf("function");
    expect(platform.pickSyncFolder).toBeTypeOf("function");
    expect(platform.restoreSyncFolder).toBeTypeOf("function");
    expect(platform.forgetSyncFolder).toBeTypeOf("function");
    expect(platform.exporter?.save).toBeTypeOf("function");
  });

  it("opens PDFs with the native dialog", async () => {
    const { native, calls } = fakeNative({ pdf_pick: () => [] });
    await createDesktopPlatform(native, createOpenFilesHub()).pickPdfs();
    expect(calls[0]?.command).toBe("pdf_pick");
  });

  it("prints through Preview on macOS and through the page on Windows", () => {
    const { native } = fakeNative();
    const mac = createDesktopPlatform(native, createOpenFilesHub(), "macos");
    expect(mac.platform).toBe("macos");
    expect(mac.exporter?.print).toBeTypeOf("function");
    expect(
      createDesktopPlatform(native, createOpenFilesHub(), "windows").exporter?.print,
    ).toBeUndefined();
  });

  it("tells macOS from Windows by the webview's user agent", () => {
    const wk =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";
    const edge =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Edg/131.0";
    expect(desktopOs(wk)).toBe("macos");
    expect(desktopOs(edge)).toBe("windows");
  });
});
