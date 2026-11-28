import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import webExtension from 'vite-plugin-web-extension';

export default defineConfig({
  plugins: [
    react(),
    webExtension({
      manifest: {
        name: 'AI JobPilot Pro',
        description: 'AI job search, resume optimization & auto-application chrome extension',
        permissions: [
          'storage',
          'tabs',
          'activeTab',
          'scripting',
          'contextMenus',
        ],
        host_permissions: [
          'https://*/*',
        ],
        action: {
          default_popup: 'index.html',
          default_title: 'AI JobPilot Pro',
        },
        side_panel: {
          default_path: 'index.html',
        },
        background: {
          service_worker: 'background/index.js',
          type: 'module',
        },
        content_scripts: [
          {
            matches: ['<all_urls>'],
            js: ['content/index.js'],
            css: ['content/index.css'],
            run_at: 'document_end',
          },
        ],
        web_accessible_resources: ['content/index.js', 'content/index.css'],
      },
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
