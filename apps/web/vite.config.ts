import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,mjs}"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
      manifest: {
        name: "Glimmark",
        short_name: "Glimmark",
        description: "Highlight PDFs anywhere. Highlights sync through your own Google Drive.",
        theme_color: "#2b3a67",
        background_color: "#faf8f4",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
        file_handlers: [
          { action: "/", accept: { "application/pdf": [".pdf"] } },
        ],
      } as never,
    }),
  ],
});
