import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

/**
 * GitHub Pages serves a project site from https://<user>.github.io/<repo>/,
 * so production builds need that sub-path as Vite's `base`.
 *
 * - The GitHub Actions workflow sets BASE_PATH automatically from the repo name.
 * - Locally `npm run build` defaults to "/brickvault/".
 * - Use BASE_PATH=/ for a user/organisation site or a custom domain.
 */
function resolveBase(command: 'build' | 'serve', isPreview: boolean): string {
  // The dev server runs at "/"; `vite preview` must match the production build.
  if (command === 'serve' && !isPreview && !process.env.BASE_PATH) return '/'
  let base = process.env.BASE_PATH ?? '/brickvault/'
  if (!base.startsWith('/')) base = `/${base}`
  if (!base.endsWith('/')) base = `${base}/`
  return base
}

export default defineConfig(({ command, isPreview }) => {
  const base = resolveBase(command, Boolean(isPreview))

  return {
    base,
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
        manifestFilename: 'manifest.webmanifest',
        manifest: {
          id: base,
          name: 'BrickVault',
          short_name: 'BrickVault',
          description:
            'Identify LEGO sets from instruction booklets, organise your collection and rebuild old sets from mixed pieces.',
          lang: 'en',
          start_url: base,
          scope: base,
          display: 'standalone',
          orientation: 'any',
          theme_color: '#F6F5F2',
          background_color: '#F6F5F2',
          categories: ['productivity', 'utilities', 'lifestyle'],
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
          shortcuts: [
            { name: 'Scan a manual', short_name: 'Scan', url: `${base}#/scanner` },
            { name: 'My Collection', short_name: 'Collection', url: `${base}#/collection` },
          ],
        },
        workbox: {
          // Application shell: precached so BrickVault opens offline.
          globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
          // OCR engine files are large; they are cached on first use instead.
          globIgnores: ['ocr/**'],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/\/ocr\//],
          cleanupOutdatedCaches: true,
          // Control the page right after the first install so OCR files and
          // images are cached during the very first session.
          clientsClaim: true,
          runtimeCaching: [
            {
              // Tesseract worker, WebAssembly core and language data (same origin).
              urlPattern: ({ url }) => url.pathname.includes('/ocr/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'brickvault-ocr',
                expiration: { maxEntries: 16 },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              // Set and part images from Rebrickable's CDN. API calls are never cached.
              urlPattern: ({ url }) => url.hostname === 'cdn.rebrickable.com',
              handler: 'CacheFirst',
              options: {
                cacheName: 'brickvault-images',
                expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 180 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
      }),
    ],
    build: {
      target: 'es2022',
      chunkSizeWarningLimit: 900,
    },
  }
})
