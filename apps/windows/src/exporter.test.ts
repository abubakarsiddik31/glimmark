import { describe, expect, it } from "vitest";
import { createExporter, printFileName } from "./exporter";
import { fakeNative } from "./testing";

const bytes = new Uint8Array([1, 2, 3]);

describe("exporter", () => {
  it("saves through the native dialog and reports the choice", async () => {
    const { native, calls } = fakeNative({
      save_file: () => "C:\\Users\\sam\\Documents\\Résumé.pdf",
    });
    expect(await createExporter(native).save(bytes, "Résumé.pdf", "application/pdf")).toBe(true);
    expect(calls[0]).toMatchObject({ command: "save_file" });
    // Header values are ASCII: the name travels percent-encoded.
    expect(calls[0]!.headers).toEqual({ "x-glimmark-name": "R%C3%A9sum%C3%A9.pdf" });
    expect(decodeURIComponent(calls[0]!.headers!["x-glimmark-name"]!)).toBe("Résumé.pdf");
  });

  it("reports a cancelled dialog as not saved", async () => {
    const { native } = fakeNative({ save_file: () => null });
    expect(await createExporter(native).save(bytes, "a.pdf", "application/pdf")).toBe(false);
  });

  it("leaves printing to the page, which WebView2 handles with its own print preview", () => {
    expect(createExporter(fakeNative().native).print).toBeUndefined();
  });

  it("on macOS hands the PDF to the shell, which opens it in Preview", async () => {
    const { native, calls } = fakeNative({ print_pdf: () => null });
    const exporter = createExporter(native, { printInPreview: true, printName: () => "Paper.pdf" });
    await exporter.print!(bytes);
    expect(calls[0]).toMatchObject({
      command: "print_pdf",
      headers: { "x-glimmark-name": "Paper.pdf" },
    });
  });

  it("names printed copies after the document", () => {
    expect(printFileName("Paper")).toBe("Paper.pdf");
    expect(printFileName("Paper.PDF")).toBe("Paper.pdf");
    expect(printFileName("  ")).toBe("Glimmark.pdf");
  });

  it("passes failures on so the app can tell the reader", async () => {
    const { native } = fakeNative({
      save_file: () => {
        throw { code: "full", message: "There is not enough space on the disk." };
      },
    });
    await expect(
      createExporter(native).save(bytes, "a.pdf", "application/pdf"),
    ).rejects.toMatchObject({
      name: "QuotaExceededError",
    });
  });
});
