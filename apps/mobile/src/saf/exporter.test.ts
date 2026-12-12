import { describe, expect, it } from "vitest";
import { createAndroidExporter } from "./exporter";
import { FakeSaf } from "./fakePlugin";

const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 13 + 5) % 256);

describe("Android exporter", () => {
  it("saves in pieces through the save dialog and finishes the file", async () => {
    const plugin = new FakeSaf();
    const data = bytes(2500);
    const exporter = createAndroidExporter(plugin, 1000);
    expect(await exporter.save(data, "Paper.pdf", "application/pdf")).toBe(true);
    expect(plugin.calls[0]).toBe("beginSave:Paper.pdf:application/pdf");
    expect(plugin.calls.filter((c) => c === "writeOutput")).toHaveLength(3);
    const written = plugin.saves.get("save-1")!;
    expect(Uint8Array.from(written.flatMap((piece) => [...piece]))).toEqual(data);
    expect(plugin.finished).toEqual(["save-1"]);
  });

  it("reports false and writes nothing when the dialog is cancelled", async () => {
    const plugin = new FakeSaf();
    plugin.saveHandle = undefined;
    const exporter = createAndroidExporter(plugin);
    expect(await exporter.save(bytes(10), "a.pdf", "application/pdf")).toBe(false);
    expect(plugin.calls).toEqual(["beginSave:a.pdf:application/pdf"]);
  });

  it("saves an empty file", async () => {
    const plugin = new FakeSaf();
    const exporter = createAndroidExporter(plugin);
    expect(await exporter.save(new Uint8Array(), "e.md", "text/markdown")).toBe(true);
    expect(plugin.finished).toEqual(["save-1"]);
  });

  it("abandons the file and reports the error when a write fails", async () => {
    const plugin = new FakeSaf();
    const exporter = createAndroidExporter(plugin, 100);
    const write = plugin.writeOutput.bind(plugin);
    let count = 0;
    plugin.writeOutput = async (options) => {
      if (++count === 2) throw { code: "IO", message: "No space left" };
      return write(options);
    };
    await expect(exporter.save(bytes(500), "a.pdf", "application/pdf")).rejects.toMatchObject({
      code: "IO",
      message: "No space left",
    });
    expect(plugin.aborted).toEqual(["save-1"]);
    expect(plugin.finished).toEqual([]);
  });

  it("prints through a print job", async () => {
    const plugin = new FakeSaf();
    await createAndroidExporter(plugin, 1000).print!(bytes(1500));
    expect(plugin.calls[0]).toBe("beginPrint:Glimmark");
    expect(plugin.finished).toEqual(["print-1"]);
    expect(plugin.saves.get("print-1")!.reduce((n, p) => n + p.length, 0)).toBe(1500);
  });
});
