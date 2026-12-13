import type { PickedPdf } from "@glimmark/app";
import type { GlimmarkSafPlugin, NativePdf } from "./api";
import { CHUNK_BYTES, base64ToBytes, concatBytes } from "./base64";
import { toSafError } from "./errors";
import { PDF_MIME, ensurePdfName, isPdfName } from "./names";

type StreamPlugin = Pick<GlimmarkSafPlugin, "openStream" | "readStream" | "closeStream">;

export interface PdfReadDeps {
  plugin: StreamPlugin;
  /**
   * Fast path: reads a whole `content://` URI straight through the WebView (no base64, no bridge
   * payloads). May throw or return nothing when the URI cannot be served that way.
   */
  fetchUri?: (uri: string) => Promise<Uint8Array | undefined>;
  chunkBytes?: number;
}

/**
 * Reads a file piece by piece through the plugin. Each piece crosses the bridge as base64, so a
 * big PDF never travels as one huge message. Always closes the native stream.
 */
export async function readInChunks(
  plugin: StreamPlugin,
  uri: string,
  chunkBytes = CHUNK_BYTES,
): Promise<Uint8Array> {
  let handle: string;
  try {
    ({ handle } = await plugin.openStream({ uri }));
  } catch (error) {
    throw toSafError(error);
  }
  return drainStream(plugin, handle, chunkBytes);
}

/** Reads an open native stream to the end, piece by piece, and always closes it. */
export async function drainStream(
  plugin: Pick<GlimmarkSafPlugin, "readStream" | "closeStream">,
  handle: string,
  chunkBytes = CHUNK_BYTES,
): Promise<Uint8Array> {
  const pieces: Uint8Array[] = [];
  try {
    for (;;) {
      const { data, eof } = await plugin.readStream({ handle, length: chunkBytes });
      const piece = base64ToBytes(data);
      if (piece.length > 0) pieces.push(piece);
      if (eof) break;
    }
  } catch (error) {
    throw toSafError(error);
  } finally {
    await plugin.closeStream({ handle }).catch(() => undefined);
  }
  return concatBytes(pieces);
}

/** Wraps a native file as the `PickedPdf` the shared app reads on demand. */
export function toPickedPdf(file: NativePdf, deps: PdfReadDeps): PickedPdf {
  return {
    name: ensurePdfName(file.name),
    size: Math.max(file.size, 0),
    async read() {
      if (deps.fetchUri) {
        try {
          const bytes = await deps.fetchUri(file.uri);
          // An empty answer for a file that has content means the fast path failed quietly.
          if (bytes && (bytes.length > 0 || file.size === 0)) return bytes;
        } catch {
          /* fall through to the streamed read */
        }
      }
      return readInChunks(deps.plugin, file.uri, deps.chunkBytes);
    },
  };
}

/** True for files a PDF handler should take: by type, or by name when the type is generic. */
export function looksLikePdf(file: NativePdf): boolean {
  if (file.mimeType === PDF_MIME) return true;
  const generic = !file.mimeType || file.mimeType === "application/octet-stream";
  return generic && isPdfName(file.name);
}
