import { describe, expect, it } from "vitest";
import { createOpenFilesHub } from "./pdfs";
import { createWindowsPlatform } from "./platform";
import { fakeNative } from "./testing";

describe("Windows platform adapter", () => {
  it("offers everything the Windows shell can do", () => {
    const platform = createWindowsPlatform(fakeNative().native, createOpenFilesHub());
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
    await createWindowsPlatform(native, createOpenFilesHub()).pickPdfs();
    expect(calls[0]?.command).toBe("pdf_pick");
  });
});
