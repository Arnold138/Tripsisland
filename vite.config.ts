import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { assetsInlineLimit: 16384 }, // le grain des tampons voyage dans le code : lisible sans réseau
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      workbox: {
        importScripts: ['push-sw.js'], // notifications
        globIgnores: ['**/land-fine-*'], // contours détaillés du globe : chargés seulement si on zoome
        cleanupOutdatedCaches: true, skipWaiting: true, clientsClaim: true,
        // Polices gardées sur le téléphone : sans réseau, l'app garde son allure et n'attend pas Google.
        runtimeCaching: [
          { urlPattern: /^https:\/\/fonts\.googleapis\.com\//, handler: 'StaleWhileRevalidate', options: { cacheName: 'polices-css' } },
          { urlPattern: /^https:\/\/fonts\.gstatic\.com\//, handler: 'CacheFirst', options: { cacheName: 'polices', expiration: { maxEntries: 30, maxAgeSeconds: 31536000 }, cacheableResponse: { statuses: [0, 200] } } }
        ]
      },
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'TripIsland',
        short_name: 'TripIsland',
        description: 'Vos voyages à deux',
        theme_color: '#0E0E0E',
        background_color: '#0E0E0E',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }
        ]
      }
    })
  ]
});
