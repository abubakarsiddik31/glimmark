import { glimmarkOcrAssets } from "@glimmark/app/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // `glimmarkOcrAssets` puts the text-recognition files under /ocr, so scanned PDFs work offline
  // from the app's own origin.
  plugins: [react(), glimmarkOcrAssets()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  test: { include: ["src/**/*.test.ts"] },
});
