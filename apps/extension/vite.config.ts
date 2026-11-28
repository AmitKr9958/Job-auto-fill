import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "url";
import autoprefixer from "autoprefixer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tailwindcss = (await import("tailwindcss")).default;

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react({
      // Enable Fast Refresh for React components
      fastRefresh: true,
    }),
  ],
  build: {
    target: "es2021",
    minify: "esbuild",
    copyPublicDir: true,
    // Multiple entry points
    rollupOptions: {
      input: {
        background: path.resolve(__dirname, "src/background/background.ts"),
        content: path.resolve(__dirname, "src/content/content.ts"),
        popup: path.resolve(__dirname, "src/popup/popup.tsx"),
        side_panel: path.resolve(__dirname, "src/side_panel/side_panel.tsx"),
      },
    },
  },
  // Optimize dependencies (don't bundle Chrome APIs)
  optimizeDeps: {
    exclude: ["chrome"],
  },
  // CSS configuration (Tailwind)
  css: {
    postcss: {
      plugins: [
        (async () => (await import("tailwindcss")).default("./tailwind.config.cjs"))(),
        autoprefixer,
      ],
    },
  },
  // Server configuration (not used in prod, but for preview)
  server: {
    port: 5173,
    host: true,
  },
});
