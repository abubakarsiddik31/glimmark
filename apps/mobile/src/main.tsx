import { Capacitor } from "@capacitor/core";
import { GlimmarkApp } from "@glimmark/app";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createPlatform } from "./platform";
import { installAndroidShell } from "./shell";

if (Capacitor.isNativePlatform()) installAndroidShell();
const platform = createPlatform();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlimmarkApp platform={platform} />
  </StrictMode>,
);
