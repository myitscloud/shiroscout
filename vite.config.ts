import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: false,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          // React + react-router
          if (
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("node_modules/react-router") ||
            id.includes("node_modules/scheduler/")
          ) {
            return "vendor-react";
          }
          // MUI — the heaviest dependency (~400 kB+ minified)
          if (id.includes("node_modules/@mui/")) {
            return "vendor-mui";
          }
          // Other large deps: emotion, tauri APIs, etc.
          if (
            id.includes("node_modules/@emotion/") ||
            id.includes("node_modules/@tauri-apps/") ||
            id.includes("node_modules/@popperjs/")
          ) {
            return "vendor-core";
          }
          // Everything else — will be split by route via React.lazy()
          return undefined;
        },
      },
    },
    chunkSizeWarningLimit: 200,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@features": path.resolve(__dirname, "./src/features"),
      "@lib": path.resolve(__dirname, "./src/lib"),
      "@components": path.resolve(__dirname, "./src/components"),
    },
  },
  test: {
    globals: true,
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["src/lib/tauri-commands.test.ts"],
    setupFiles: ["./src/__tests__/setup.ts"],
  },
});


