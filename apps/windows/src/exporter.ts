import type { ExportHandler } from "@glimmark/app";
import { toError, type Native } from "./native";

export interface ExporterOptions {
  /**
   * Print by opening the PDF in Preview (macOS). WKWebView ignores `print()` in a page, so the
   * shared app's hidden print frame would do nothing there.
   */
  printInPreview?: boolean;
  /** The name Preview shows for a printed PDF. Defaults to the window title (the document). */
  printName?: () => string;
}

/** `title` as a file name for a printed copy: `Paper.pdf` for "Paper" or "Paper.pdf". */
export function printFileName(title: string): string {
  const base = title.trim().replace(/\.pdf$/i, "") || "Glimmark";
  return `${base}.pdf`;
}

/**
 * Saving through the shell's native "Save as" dialog. The webviews have no download manager, so
 * the page's usual `<a download>` would do nothing useful. On Windows printing is left to the
 * shared app: it prints from a hidden frame, which WebView2 answers with its own print preview.
 */
export function createExporter(native: Native, options: ExporterOptions = {}): ExportHandler {
  const send = async <T>(command: string, bytes: Uint8Array, filename: string) => {
    try {
      return await native.invokeBytes<T>(command, bytes, {
        // Header values are ASCII, so a name like "Résumé.pdf" travels percent-encoded.
        "x-glimmark-name": encodeURIComponent(filename),
      });
    } catch (thrown) {
      throw toError(thrown);
    }
  };
  const printName = options.printName ?? (() => document.title);
  return {
    async save(bytes, filename) {
      // The shell answers with the chosen path, or null when the reader cancelled.
      return (await send<string | null>("save_file", bytes, filename)) !== null;
    },
    ...(options.printInPreview && {
      async print(bytes: Uint8Array) {
        await send<void>("print_pdf", bytes, printFileName(printName()));
      },
    }),
  };
}
