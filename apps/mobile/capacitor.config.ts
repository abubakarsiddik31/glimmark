import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "dev.glimmark.app",
  appName: "Glimmark",
  webDir: "dist",
  android: {
    // Never allow mixed content; the app itself makes no network requests.
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      // The page draws edge to edge (`viewport-fit=cover`) and reads the insets from
      // `env(safe-area-inset-*)`. Declaring it here avoids a layout jump on first paint.
      initialViewportFitValueHint: "cover",
      // Icons follow the device's light or dark mode, which is also what the page's theme follows.
      style: "DEFAULT",
    },
  },
};

export default config;
