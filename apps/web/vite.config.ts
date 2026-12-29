import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Adds the generated iOS splash screen links (scripts/gen-icons.mjs) to index.html. */
const appleSplash = (): Plugin => ({
  name: 'apple-splash',
  transformIndexHtml: (html) =>
    html.replace(
      '<!--apple-splash-->',
      readFileSync(new URL('brand/splash-links.html', import.meta.url), 'utf8'),
    ),
});

const icon = (size: number, purpose: 'any' | 'maskable') => ({
  src: `/icons/manifest-icon-${size}.maskable.png`,
  sizes: `${size}x${size}`,
  type: 'image/png',
  purpose,
});

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    appleSplash(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Toe to Toe',
        short_name: 'Toe to Toe',
        display: 'standalone',
        start_url: '/',
        // Dark --bg token: the manifest cannot read CSS variables.
        theme_color: '#0a0d12',
        background_color: '#0a0d12',
        icons: [icon(192, 'any'), icon(512, 'any'), icon(192, 'maskable'), icon(512, 'maskable')],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg}', 'icons/*.png'],
        navigateFallback: '/index.html',
        // Push and notification taps (public/push-sw.js).
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  // VITE_* settings live in the repo-root .env.local (see .env.example), or come from CI.
  envDir: '../..',
  server: { port: 5173 },
});
