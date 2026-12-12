import {
  GlimmarkApp,
  browserPickPdfs,
  browserFolderSupport,
  type PlatformAdapter,
} from "@glimmark/app";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// M4 adds Tauri specifics: opening a PDF from the command line (file association).
const platform: PlatformAdapter = {
  platform: "windows",
  pickPdfs: browserPickPdfs,
  ...browserFolderSupport,
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlimmarkApp platform={platform} />
  </StrictMode>,
);
