import { App } from "@capacitor/app";
import { Network } from "@capacitor/network";
import { handleBack } from "./backButton";
import { bridgeLifecycleEvents } from "./lifecycle";

/** Wires the Android hardware and system events to the page. Call once, when running as the app. */
export function installAndroidShell(): void {
  void App.addListener("backButton", () => {
    if (handleBack() === "exit") void App.exitApp();
  });
  bridgeLifecycleEvents({ app: App, network: Network });
}
