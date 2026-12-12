import type { PickedPdf } from "@glimmark/app";
import { toError, type Native } from "./native";

/** A PDF the shell has handed out and will let the page read. */
export interface PdfInfo {
  path: string;
  name: string;
  size: number;
}

/** A `PickedPdf` whose bytes are fetched from the shell only when the app asks for them. */
export function pickedFromInfo(native: Native, info: PdfInfo): PickedPdf {
  return {
    name: info.name,
    size: info.size,
    async read() {
      try {
        return new Uint8Array(await native.invoke<ArrayBuffer>("pdf_read", { path: info.path }));
      } catch (thrown) {
        throw toError(thrown);
      }
    },
  };
}

/** The native "Open PDF" dialog, with several files allowed. Empty when the reader cancels. */
export async function pickPdfs(native: Native): Promise<PickedPdf[]> {
  try {
    const infos = await native.invoke<PdfInfo[]>("pdf_pick");
    return infos.map((info) => pickedFromInfo(native, info));
  } catch (thrown) {
    throw toError(thrown);
  }
}

export interface OpenFilesHub {
  /** Hand files to the app, or hold them until it is listening. */
  deliver(files: PickedPdf[]): void;
  /** `PlatformAdapter.onOpenFiles`. */
  onOpenFiles(listener: (files: PickedPdf[]) => void): () => void;
}

/**
 * Brings files to whoever is listening. Files that arrive while nobody listens (the app is still
 * loading its library) wait and go to the first listener, so a PDF opened by double-clicking is
 * never lost to a start-up race.
 */
export function createOpenFilesHub(): OpenFilesHub {
  const listeners = new Set<(files: PickedPdf[]) => void>();
  let waiting: PickedPdf[] = [];

  return {
    deliver(files) {
      if (files.length === 0) return;
      if (listeners.size === 0) {
        waiting = [...waiting, ...files];
        return;
      }
      for (const listener of listeners) listener(files);
    },
    onOpenFiles(listener) {
      listeners.add(listener);
      if (waiting.length > 0) {
        const files = waiting;
        waiting = [];
        listener(files);
      }
      return () => listeners.delete(listener);
    },
  };
}

/**
 * Collect PDFs that arrive from outside (the command line, "Open with Glimmark", a second copy of
 * the app) and deliver them to `hub`. Returns a function that stops listening.
 */
export async function receiveLaunchedFiles(native: Native, hub: OpenFilesHub): Promise<() => void> {
  const drain = async () => {
    try {
      const infos = await native.invoke<PdfInfo[]>("pdf_pending");
      hub.deliver(infos.map((info) => pickedFromInfo(native, info)));
    } catch {
      /* nothing was waiting, or the shell is closing */
    }
  };
  // Listen first, then look for files that came with the launch, so none can fall in between.
  const stop = await native.listen("open-files", () => void drain());
  await drain();
  return stop;
}
