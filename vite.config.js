import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  optimizeDeps: {
    noDiscovery: true,
  },
  css: {
    postcss: {
      plugins: [],
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    watch: {
      usePolling: true,
      interval: 500,
      ignored: ["**/node_modules/**", "**/.git/**", "**/dist/**"],
    },
  },
});
