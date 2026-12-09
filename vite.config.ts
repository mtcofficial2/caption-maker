import adapter from '@sveltejs/adapter-static';
import { withPwa } from '@vite-pwa/sveltekit';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: withPwa(
    {
      adapter: adapter(),
      paths: { relative: true },
      version: { pollInterval: 60_000 }
    },
    {
      filename: 'sw.js',
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: './',
        name: 'Chameleon Caption Maker',
        short_name: 'Chameleon',
        description: 'Make caption cards and photo graphics, then save them as PNG files.',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f3efe7',
        theme_color: '#0750ad',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      generateSW: {
        globPatterns: ['client/**/*.{js,css,ico,png,svg,webp,webmanifest,woff2}', 'prerendered/**/*.{html,json}'],
        globIgnores: ['**/legacy/**'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\/legacy\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false
      },
      devOptions: { enabled: false }
    }
  )
});
