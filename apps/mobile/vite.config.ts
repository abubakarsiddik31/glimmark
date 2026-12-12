import { glimmarkOcrAssets } from "@glimmark/app/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // `glimmarkOcrAssets` copies the text-recognition worker, wasm cores and English model into
  // `dist/ocr/`, which Capacitor packs into the APK, so scanned PDFs work offline.
  plugins: [react(), glimmarkOcrAssets()],
  // Capacitor serves from the app's own origin; relative paths keep assets resolvable.
  base: "./",
});
