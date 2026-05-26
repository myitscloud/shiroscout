import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  clearScreen: false,
  optimizeDeps: {
    esbuildOptions: {
      loader: {
        ".js": "jsx",
      },
    },
  },
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  resolve: {
    alias: {
      "@":           path.resolve(__dirname, "./src"),
      "layouts":     path.resolve(__dirname, "./src/layouts"),
      "components":  path.resolve(__dirname, "./src/components"),
      "assets":      path.resolve(__dirname, "./src/assets"),
      "context":     path.resolve(__dirname, "./src/context"),
      "examples":    path.resolve(__dirname, "./src/examples"),
      "page.routes": path.resolve(__dirname, "./src/page.routes"),
      // Force all react-router-dom imports to use react-router v7
      "react-router-dom": path.resolve(__dirname, "./node_modules/react-router"),
    },
  },
});