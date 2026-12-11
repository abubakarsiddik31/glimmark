import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // Capacitor serves from the app's own origin; relative paths keep assets resolvable.
  base: "./",
});
