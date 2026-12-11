import { GlimmarkApp, browserPickPdf, type PlatformAdapter } from "@glimmark/app";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// M6 replaces this with a Tauri adapter: PKCE loopback sign-in, Credential Manager, file association.
const platform: PlatformAdapter = {
  platform: "windows",
  pickPdf: browserPickPdf,
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlimmarkApp platform={platform} />
  </StrictMode>,
);
