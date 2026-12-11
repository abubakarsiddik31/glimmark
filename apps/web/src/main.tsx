import {
  GlimmarkApp,
  browserPickPdf,
  browserPickSyncFolder,
  type PlatformAdapter,
} from "@glimmark/app";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

const platform: PlatformAdapter = {
  platform: "web",
  pickPdf: browserPickPdf,
  pickSyncFolder: browserPickSyncFolder,
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlimmarkApp platform={platform} />
  </StrictMode>,
);
