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
export default defineConfig(({ command }) => {
  const build = command === "build" ? getBuildVersion() : null;
  const versionManifest: Plugin = {
    name: "rustmovie-version-manifest",
    apply: "build",
    generateBundle() {
      if (build) this.emitFile({
        type: "asset",
        fileName: "version.json",
        source: JSON.stringify({ id: build.id, label: build.label }),
      });
    },
  };
  return {
    define: { __RUST_MOVIE_BUILD__: JSON.stringify(build) },
    plugins: [react(), tailwindcss(), filmArtwork, versionManifest],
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
  };
});
