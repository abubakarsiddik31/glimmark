import { GlimmarkApp, browserPickPdfs, type PlatformAdapter } from "@glimmark/app";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// M5 replaces this with a native adapter: Storage Access Framework folder picker, file intents.
const platform: PlatformAdapter = {
  platform: "android",
  pickPdfs: browserPickPdfs,
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlimmarkApp platform={platform} />
  </StrictMode>,
);
