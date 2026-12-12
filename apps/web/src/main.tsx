import {
  GlimmarkApp,
  browserPickPdfs,
  isPdfFile,
  pickedFromFile,
  browserFolderSupport,
  createFolderSupport,
  type PlatformAdapter,
} from "@glimmark/app";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// Development only: `?test-folder` syncs into browser-private storage, so the flow can be tried
// without a system folder dialog.
const testFolder =
  import.meta.env.DEV && new URLSearchParams(location.search).has("test-folder")
    ? createFolderSupport(async () => {
        const root = await navigator.storage.getDirectory();
        return root.getDirectoryHandle("Glimmark test folder", { create: true });
      })
    : undefined;

interface LaunchQueue {
  setConsumer(consumer: (params: { files: FileSystemFileHandle[] }) => void): void;
}

/** PDFs opened with the installed app ("Open with Glimmark") arrive through the launch queue. */
function onOpenFiles(handler: Parameters<NonNullable<PlatformAdapter["onOpenFiles"]>>[0]) {
  const queue = (window as unknown as { launchQueue?: LaunchQueue }).launchQueue;
  let live = true;
  queue?.setConsumer(async (params) => {
    const files = await Promise.all(params.files.map((handle) => handle.getFile()));
    const pdfs = files.filter(isPdfFile).map(pickedFromFile);
    if (live && pdfs.length > 0) handler(pdfs);
  });
  return () => {
    live = false;
  };
}

const platform: PlatformAdapter = {
  platform: "web",
  pickPdfs: browserPickPdfs,
  onOpenFiles,
  ...(testFolder ?? browserFolderSupport),
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlimmarkApp platform={platform} />
  </StrictMode>,
);
