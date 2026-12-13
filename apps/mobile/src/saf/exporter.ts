import type { ExportHandler } from "@glimmark/app";
import type { GlimmarkSafPlugin } from "./api";
import { CHUNK_BYTES, bytesToBase64 } from "./base64";
import { toSafError } from "./errors";

type ExportPlugin = Pick<
  GlimmarkSafPlugin,
  "beginSave" | "beginPrint" | "writeOutput" | "finishOutput" | "abortOutput"
>;

/** Sends the bytes to the native side piece by piece, then completes (or abandons) the file. */
export async function pump(
  plugin: Pick<GlimmarkSafPlugin, "writeOutput" | "finishOutput" | "abortOutput">,
  handle: string,
  bytes: Uint8Array,
  chunkBytes: number,
): Promise<void> {
  try {
    for (let at = 0; at < bytes.length; at += chunkBytes) {
      await plugin.writeOutput({
        handle,
        data: bytesToBase64(bytes.subarray(at, at + chunkBytes)),
      });
    }
    await plugin.finishOutput({ handle });
  } catch (error) {
    await plugin.abortOutput({ handle }).catch(() => undefined);
    throw toSafError(error);
  }
}

/**
 * Saving and printing for the Android app. A WebView has no download manager and no print dialog
 * for a page's own files, so "Save as", the original, the highlights list and "Print" go through
 * Android's save dialog (any provider, Drive included) and its print framework instead.
 */
export function createAndroidExporter(
  plugin: ExportPlugin,
  chunkBytes = CHUNK_BYTES,
): ExportHandler {
  return {
    async save(bytes, filename, type) {
      let handle: string | undefined;
      try {
        ({ handle } = await plugin.beginSave({ filename, type }));
      } catch (error) {
        throw toSafError(error);
      }
      if (!handle) return false; // They closed the dialog.
      await pump(plugin, handle, bytes, chunkBytes);
      return true;
    },
    async print(bytes) {
      let handle: string;
      try {
        ({ handle } = await plugin.beginPrint({ title: "Glimmark" }));
      } catch (error) {
        throw toSafError(error);
      }
      await pump(plugin, handle, bytes, chunkBytes);
    },
  };
}
