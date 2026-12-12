import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { browserFolderSupport, browserPickPdfs, type PlatformAdapter } from "@glimmark/app";
import { GlimmarkSaf, type GlimmarkSafPlugin } from "./saf/api";
import { createAndroidExporter } from "./saf/exporter";
import { createOpenFilesHub } from "./saf/openFiles";
import { looksLikePdf, toPickedPdf, type PdfReadDeps } from "./saf/pdfFiles";
import { createAndroidFolderSupport, type KeyValueStore } from "./saf/syncFolder";

const preferencesStore: KeyValueStore = {
  get: async (key) => (await Preferences.get({ key })).value,
  set: (key, value) => Preferences.set({ key, value }),
  remove: (key) => Preferences.remove({ key }),
};

/** Reads a content URI through the WebView's own request handler: no base64, no bridge payload. */
async function fetchContentUri(uri: string): Promise<Uint8Array | undefined> {
  const response = await fetch(Capacitor.convertFileSrc(uri));
  return response.ok ? new Uint8Array(await response.arrayBuffer()) : undefined;
}

interface AndroidPlatformDeps {
  plugin: GlimmarkSafPlugin;
  store: KeyValueStore;
  fetchUri?: PdfReadDeps["fetchUri"];
}

/** The adapter the shared app runs on in the Android app. Everything native goes through `plugin`. */
export function createAndroidPlatform({
  plugin,
  store,
  fetchUri,
}: AndroidPlatformDeps): PlatformAdapter {
  const read: PdfReadDeps = { plugin, fetchUri };
  return {
    platform: "android",
    async pickPdfs() {
      const { files } = await plugin.pickPdfs();
      return files.map((file) => toPickedPdf(file, read));
    },
    onOpenFiles: createOpenFilesHub(plugin, (files) =>
      files.filter(looksLikePdf).map((file) => toPickedPdf(file, read)),
    ),
    exporter: createAndroidExporter(plugin),
    ...createAndroidFolderSupport({ plugin, store }),
  };
}

/**
 * The adapter for this run. Outside the Android app (`pnpm dev` in a desktop browser) the native
 * plugin does not exist, so the browser's file and folder pickers stand in and the UI stays testable.
 */
export function createPlatform(): PlatformAdapter {
  if (!Capacitor.isNativePlatform()) {
    return { platform: "android", pickPdfs: browserPickPdfs, ...browserFolderSupport };
  }
  return createAndroidPlatform({
    plugin: GlimmarkSaf,
    store: preferencesStore,
    fetchUri: fetchContentUri,
  });
}
