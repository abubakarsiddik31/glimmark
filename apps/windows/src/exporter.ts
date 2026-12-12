import type { ExportHandler } from "@glimmark/app";
import { toError, type Native } from "./native";

/**
 * Saving through the shell's native "Save as" dialog. WebView2 has no download manager, so the
 * page's usual `<a download>` would do nothing useful. Printing is left to the shared app: it
 * prints from a hidden frame, which WebView2 answers with its own print preview.
 */
export function createExporter(native: Native): ExportHandler {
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
  return {
    async save(bytes, filename) {
      // The shell answers with the chosen path, or null when the reader cancelled.
      return (await send<string | null>("save_file", bytes, filename)) !== null;
    },
  };
}
