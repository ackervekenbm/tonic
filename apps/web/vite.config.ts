// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { getConfig } from '@lingui/conf';
import { lingui } from '@lingui/vite-plugin';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const api = 'http://localhost:8080';
// Explicit, so the config is found when vitest runs from the repo root.
const configPath = fileURLToPath(new URL('./lingui.config.ts', import.meta.url));
const linguiConfig = getConfig({ configPath });

// Build facts for Settings → About. The image build passes them; a local build shows "development build".
const build = {
  __BUILD_SHA__: JSON.stringify(process.env.COMMIT_SHA || 'dev'),
  __BUILD_TIME__: JSON.stringify(process.env.BUILD_TIME || ''),
  __REPO__: JSON.stringify(process.env.GITHUB_REPOSITORY || 'ackervekenbm/tonic'),
};

export default defineConfig({
  define: build,
  plugins: [
    react(),
    babel({ plugins: [['@lingui/babel-plugin-lingui-macro', { linguiConfig }]] }),
    lingui({ configPath }),
    tailwindcss(),
    // Dev keeps the service worker off (devOptions default) so local work is never served from a cache.
    VitePWA({
      registerType: 'autoUpdate',
      includeManifestIcons: false, // the icons already match globPatterns
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,svg,png}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/healthz/],
        // Piano samples (/samples/piano/*.mp3) are fetched on first play, then served from the cache. Nothing matches /api/.
        runtimeCaching: [{ urlPattern: /\/samples\//, handler: 'CacheFirst', options: { cacheName: 'samples' } }],
      },
      manifest: {
        name: 'Tonic',
        short_name: 'Tonic',
        display: 'standalone',
        theme_color: '#0b0b0d',
        background_color: '#0b0b0d',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  server: { proxy: { '/api': api, '/healthz': api } },
});
