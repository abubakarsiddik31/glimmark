import { GlimmarkApp } from "@glimmark/app";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { tauriNative } from "./native";
import { createOpenFilesHub, receiveLaunchedFiles } from "./pdfs";
import { createDesktopPlatform, desktopOs } from "./platform";
import { installWindowBehavior } from "./window";

const hub = createOpenFilesHub();
const platform = createDesktopPlatform(tauriNative, hub, desktopOs(navigator.userAgent));

// PDFs that came with the launch ("Open with Glimmark", the command line) and from a second copy
// of the app. They wait in the hub until the library has loaded.
void receiveLaunchedFiles(tauriNative, hub);
installWindowBehavior(tauriNative, hub);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlimmarkApp platform={platform} />
  </StrictMode>,
);
