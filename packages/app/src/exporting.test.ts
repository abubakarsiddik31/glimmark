import { describe, expect, it, vi } from "vitest";
import { downloadText, exportFile, printPdf, saveAs } from "./exporting";
import type { ExportHandler } from "./platform";

const bytes = new Uint8Array([1, 2, 3]);

function host(overrides: Partial<ExportHandler> = {}): ExportHandler {
  return { save: vi.fn(async () => true), ...overrides };
}

describe("exporting through a host", () => {
  it("saves a PDF with the host's dialog and reports whether it was saved", async () => {
    const exporter = host();
    expect(await saveAs(bytes, "My: paper", exporter)).toBe(true);
    expect(exporter.save).toHaveBeenCalledWith(bytes, "My_ paper.pdf", "application/pdf");

    const cancelled = host({ save: vi.fn(async () => false) });
    expect(await saveAs(bytes, "x", cancelled)).toBe(false);
  });

  it("saves highlights as a Markdown file", async () => {
    const exporter = host();
    await downloadText("# Notes", "Book highlights", "md", exporter);
    const [data, filename, type] = vi.mocked(exporter.save).mock.calls[0]!;
    expect(new TextDecoder().decode(data)).toBe("# Notes");
    expect(filename).toBe("Book highlights.md");
    expect(type).toBe("text/markdown");
  });

  it("labels CSV and JSON highlight files with their own types", async () => {
    const exporter = host();
    await downloadText("a,b", "Book highlights", "csv", exporter);
    await downloadText("{}", "Book highlights", "json", exporter);
    const calls = vi.mocked(exporter.save).mock.calls;
    expect(calls.map(([, name, type]) => [name, type])).toEqual([
      ["Book highlights.csv", "text/csv"],
      ["Book highlights.json", "application/json"],
    ]);
  });

  it("saves the original file under the name it was given", async () => {
    const exporter = host();
    await exportFile(bytes, "a.pdf", "application/pdf", exporter);
    expect(exporter.save).toHaveBeenCalledWith(bytes, "a.pdf", "application/pdf");
  });

  it("prints through the host when it can", async () => {
    const print = vi.fn(async () => undefined);
    await printPdf(bytes, host({ print }));
    expect(print).toHaveBeenCalledWith(bytes);
  });
});
