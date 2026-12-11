import { GlimmarkApp, browserPickPdf, type PlatformAdapter } from "@glimmark/app";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// M5 replaces this with a native adapter: Google sign-in, secure storage, file intents, WorkManager.
const platform: PlatformAdapter = {
  platform: "android",
  pickPdf: browserPickPdf,
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlimmarkApp platform={platform} />
  </StrictMode>,
);
