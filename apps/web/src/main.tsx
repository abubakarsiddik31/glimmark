import {
  GlimmarkApp,
  browserPickPdf,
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

const platform: PlatformAdapter = {
  platform: "web",
  pickPdf: browserPickPdf,
  ...(testFolder ?? browserFolderSupport),
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlimmarkApp platform={platform} />
  </StrictMode>,
);
