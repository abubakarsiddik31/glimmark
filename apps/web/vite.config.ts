import { glimmarkOcrAssets } from "@glimmark/app/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    glimmarkOcrAssets(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,mjs,ico}"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // Text recognition is big (about 15 MB) and rarely needed: keep it out of the install
        // and cache it the first time it is used, so it then works offline.
        globIgnores: ["ocr/**"],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith("/ocr/"),
            handler: "CacheFirst",
            options: { cacheName: "glimmark-ocr", expiration: { maxEntries: 20 } },
          },
        ],
      },
      manifest: {
        id: "/",
        name: "Glimmark",
        short_name: "Glimmark",
        description: "Highlight PDFs anywhere. Highlights sync through your own Google Drive.",
        theme_color: "#fbf9f4",
        background_color: "#fbf9f4",
        display: "standalone",
        categories: ["productivity", "books"],
        start_url: "/",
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
        file_handlers: [{ action: "/", accept: { "application/pdf": [".pdf"] } }],
        // Opening a PDF with Glimmark while it is already running reuses that window.
        launch_handler: { client_mode: ["focus-existing", "auto"] },
      } as never,
    }),
  ],
});
