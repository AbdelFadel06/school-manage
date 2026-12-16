import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { visualizer } from 'rollup-plugin-visualizer';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // injectManifest : service worker écrit à la main (src/sw.ts). Évite aussi un bug de
      // generateSW avec les chemins contenant une apostrophe (« 2026's Projects »).
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon.svg', 'fonts/*.woff2'],
      manifest: {
        name: 'Gestion scolaire',
        short_name: 'École',
        lang: 'fr',
        start_url: '/',
        display: 'standalone',
        background_color: '#F8FAFC',
        theme_color: '#1D4ED8',
        icons: [{ src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,webp,woff2}'],
      },
    }),
    // Analyse du bundle : ANALYZE=1 pnpm build → dist/stats.json
    process.env.ANALYZE
      ? visualizer({ filename: 'dist/stats.json', template: 'raw-data', gzipSize: true })
      : null,
  ],
  server: {
    port: 5173,
    // API_URL : utilisé par les tests E2E, qui lancent leur propre API sur une base séparée.
    proxy: { '/api': process.env.API_URL ?? 'http://localhost:3000' },
  },
});
