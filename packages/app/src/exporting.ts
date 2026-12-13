import type { ExportHandler } from "./platform";

const safeName = (name: string) => name.replace(/[\\/:*?"<>|]+/g, "_").trim() || "document";

function toBlob(bytes: Uint8Array, type: string): Blob {
  // Copy into a plain ArrayBuffer so the Blob never aliases a shared buffer.
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type });
}

export function downloadBytes(bytes: Uint8Array, filename: string, type = "application/pdf"): void {
  const url = URL.createObjectURL(toBlob(bytes, type));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

type SavePicker = (options: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle>;

/**
 * "Save as": a file dialog where the browser has one, a download everywhere else.
 * Returns false if the user cancelled.
 */
export async function saveAs(
  bytes: Uint8Array,
  name: string,
  exporter?: ExportHandler,
): Promise<boolean> {
  const filename = `${safeName(name)}.pdf`;
  if (exporter) return exporter.save(bytes, filename, "application/pdf");
  const picker = (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
  if (!picker) {
    downloadBytes(bytes, filename);
    return true;
  }
  try {
    const handle = await picker.call(window, {
      suggestedName: filename,
      types: [{ description: "PDF document", accept: { "application/pdf": [".pdf"] } }],
    });
    const out = await handle.createWritable();
    await out.write(toBlob(bytes, "application/pdf"));
    await out.close();
    return true;
  } catch (e) {
    if ((e as DOMException).name === "AbortError") return false;
    throw e;
  }
}

/** Hand a file to the host's save dialog, or download it where the host has none. */
export async function exportFile(
  bytes: Uint8Array,
  filename: string,
  type: string,
  exporter?: ExportHandler,
): Promise<void> {
  if (exporter) await exporter.save(bytes, filename, type);
  else downloadBytes(bytes, filename, type);
}

const TEXT_TYPES: Record<string, string> = {
  md: "text/markdown",
  csv: "text/csv",
  json: "application/json",
};

export function downloadText(
  text: string,
  name: string,
  extension = "md",
  exporter?: ExportHandler,
): Promise<void> {
  return exportFile(
    new TextEncoder().encode(text),
    `${safeName(name)}.${extension}`,
    TEXT_TYPES[extension] ?? "text/plain",
    exporter,
  );
}

/** Print a PDF using a hidden frame, so the reader stays on screen. */
export function printPdf(bytes: Uint8Array, exporter?: ExportHandler): void | Promise<void> {
  if (exporter?.print) return exporter.print(bytes);
  const url = URL.createObjectURL(toBlob(bytes, "application/pdf"));
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  frame.src = url;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    // Keep the frame long enough for the print dialog to read it.
    setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 60_000);
  };
  document.body.append(frame);
}
