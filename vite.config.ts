import { defineConfig } from "vite";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

import { getBuildVersion } from "./scripts/build-version.mjs";
import { filmArtworkMiddleware } from "./server/filmArtwork.mjs";

const filmArtwork: Plugin = {
  name: "film-artwork",
  configureServer(server) {
    server.middlewares.use(filmArtworkMiddleware);
  },
  configurePreviewServer(server) {
    server.middlewares.use(filmArtworkMiddleware);
  },
};

// Tauri expects a fixed dev server port.
export default defineConfig(({ command }) => ({
  define: { __RUST_MOVIE_BUILD__: JSON.stringify(command === "build" ? getBuildVersion() : null) },
  plugins: [react(), tailwindcss(), filmArtwork],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      // Tell Tauri not to reload when Rust files change.
      ignored: ["**/src-tauri/**"],
    },
  },
  build: {
    target: "es2022",
    minify: "esbuild",
    sourcemap: false,
  },
}));
