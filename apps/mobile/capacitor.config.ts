import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.glimmark",
  appName: "Glimmark",
  webDir: "dist",
  android: {
    // Never allow mixed content; all network calls are HTTPS to Google.
    allowMixedContent: false,
  },
};

export default config;
