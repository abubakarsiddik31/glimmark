import { glimmarkOcrAssets } from "@glimmark/app/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// Where the app is served from. "/" for a domain root; "/glimmark/app/" on GitHub Pages.
// Set VITE_BASE to change it: the manifest, service worker scope and asset URLs follow.
function normalizeBase(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || trimmed === "/") return "/";
  return `/${trimmed.replace(/^\/+|\/+$/g, "")}/`;
}
const base = normalizeBase(process.env.VITE_BASE);

export default defineConfig({
  base,
  plugins: [
    react(),
    glimmarkOcrAssets(),
    VitePWA({
      registerType: "autoUpdate",
      scope: base,
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,mjs,ico}"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // Text recognition is big (about 15 MB) and rarely needed: keep it out of the install
        // and cache it the first time it is used, so it then works offline.
        globIgnores: ["ocr/**"],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith(`${base}ocr/`),
            handler: "CacheFirst",
            options: { cacheName: "glimmark-ocr", expiration: { maxEntries: 20 } },
          },
        ],
      },
      manifest: {
        id: base,
        name: "Glimmark",
        short_name: "Glimmark",
        description: "Highlight PDFs anywhere. Highlights sync through your own Google Drive.",
        theme_color: "#fbf9f4",
        background_color: "#fbf9f4",
        display: "standalone",
        categories: ["productivity", "books"],
        start_url: base,
        scope: base,
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          {
            src: "icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
        file_handlers: [{ action: base, accept: { "application/pdf": [".pdf"] } }],
        // Opening a PDF with Glimmark while it is already running reuses that window.
        launch_handler: { client_mode: ["focus-existing", "auto"] },
      } as never,
    }),
  ],
});
