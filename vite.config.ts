/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
// Relative base: the same build works at a domain root or in a sub-folder, with no server rules.
export default defineConfig({
  base: './',
  plugins: [react(), { name: 'splash', transformIndexHtml: h => h.replace('<!--splash-->', readFileSync('scripts/splash.html', 'utf8')) },
    VitePWA({
      registerType: 'prompt', injectRegister: false, includeAssets: ['icons/*'],
      manifest: { id: './', name: 'Hifz', short_name: 'Hifz', description: 'A private Qur’an memorisation and revision companion.', lang: 'en', start_url: './', scope: './', display: 'standalone', orientation: 'any', background_color: '#05221A', theme_color: '#05221A', categories: ['education', 'lifestyle'],
        icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] },
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,json,svg}', 'icons/*.png'], maximumFileSizeToCacheInBytes: 4e6, navigateFallback: 'index.html', cleanupOutdatedCaches: true },
    })],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/unit/**/*.test.ts'], setupFiles: ['fake-indexeddb/auto'] },
})
