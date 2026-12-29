import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    rollupOptions: {
      output: {
        // Bibliothèques dans un fichier stable : il reste en cache d'une version à l'autre.
        manualChunks: (id: string) => (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run|dexie|dexie-react-hooks)\//.test(id) ? 'vendor' : undefined),
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.png', 'icons/apple-touch-icon.png'],
      injectManifest: { globPatterns: ['**/*.{js,css,html,woff2,png,svg,webp}'] },
      manifest: {
        id: '/',
        name: 'B.I.KUGAN',
        short_name: 'B.I.KUGAN',
        description: 'Think. Act. Remember. Evolve.',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'any',
        background_color: '#F4EFE5',
        theme_color: '#F4EFE5',
        icons: [
          { src: '/icons/icon-192.png?v=2', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png?v=2', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-192.png?v=2', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/maskable-512.png?v=2', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [{ name: 'Ma journée', short_name: 'Ma journée', url: '/' }],
      },
    }),
  ],
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as never);
