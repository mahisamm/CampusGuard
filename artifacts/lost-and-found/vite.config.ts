import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
// vitest/config re-exports Vite's defineConfig with the `test` block typed,
// so one config file covers both the build and the test runner.
import { defineConfig } from "vitest/config";

const port = Number(process.env.PORT || 5173);
if (!Number.isFinite(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${process.env.PORT}"`);
}

/** Where the Spring backend is listening during local development. */
const apiTarget = process.env.API_PROXY_TARGET || "http://localhost:8080";

export default defineConfig({
  base: process.env.BASE_PATH || "/",
  plugins: [react(), tailwindcss()],

  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
    dedupe: ["react", "react-dom"],
  },

  root: path.resolve(import.meta.dirname),

  build: {
    // Emitted straight into the backend's static resources, so `mvn package`
    // produces one deployable jar that serves both the API and this app.
    outDir: path.resolve(import.meta.dirname, "../../backend-java/src/main/resources/static"),
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      output: {
        // Splitting the heavy, rarely-changing libraries into their own chunks
        // means a routine app deploy does not invalidate them in every cache.
        manualChunks: {
          react: ["react", "react-dom", "wouter"],
          query: ["@tanstack/react-query"],
          charts: ["recharts"],
          realtime: ["@stomp/stompjs"],
        },
      },
    },
  },

  server: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    proxy: {
      // Same-origin in the browser, so cookies and CSRF behave exactly as they
      // do in production.
      "/api": { target: apiTarget, changeOrigin: true },
      "/ws": { target: apiTarget, ws: true, changeOrigin: true },
    },
    fs: { strict: true, deny: ["**/.*"] },
  },

  preview: { port, host: "0.0.0.0", allowedHosts: true },

  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    css: false,
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
});
