import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import webExtension from 'vite-plugin-web-extension';

export default defineConfig({
  plugins: [
    react(),
    webExtension({
      manifest: "public/manifest.json",
      contentSrcLoader: {
        entry: 'src/content/content.ts',
        matchLocations: ['<all_urls>'],
      },
      swSrcLoader: {
        entry: 'src/background/background.ts',
      },
      html: {
        entries: {
          popup: 'src/popup/popup.tsx',
          side_panel: 'src/side_panel/side_panel.tsx',
          'index.html': 'src/popup/popup.tsx',
        },
      },
    }),
  ],
  build: {
    outDir: 'dist',
    EmptyOutDir: true,
  },
});
