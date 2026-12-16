import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// `vite build --mode ios` (or `android`) bundles the app for Capacitor: Bricolage Grotesque comes from @fontsource-variable (native/fonts.ts),
// and the web-only head scripts (www redirect, early /api preloads) would misfire on the app's local origin.
const nativeHtml = (): Plugin => ({
  name: 'vekt-native-html',
  transformIndexHtml: (html) =>
    html
      .replace(/\s*<link rel="preconnect" href="https:\/\/fonts\.(googleapis|gstatic)\.com"[^>]*>/g, '')
      .replace(/\s*<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/g, '')
      .replace(/\s*<!-- vektclimb\.com is the one address[\s\S]*?<\/script>/, '')
      .replace(/\s*<!-- Start the map's API calls now[\s\S]*?<script data-early-fetch>[\s\S]*?<\/script>/, ''),
});

// `API_PROXY=https://<remote worker>` serves this dev build against that worker. The worker refuses sign-in from
// another origin (`bad_origin`), so the proxy sends the remote's own Host and Origin, and carries the live WebSocket.
function apiProxy(remote: string | undefined) {
  if (!remote) return 'http://localhost:8787';
  return {
    target: remote,
    changeOrigin: true,
    ws: true,
    configure: (proxy: { on: (event: string, fn: (req: { setHeader: (k: string, v: string) => void }) => void) => void }) => {
      proxy.on('proxyReq', (req) => req.setHeader('origin', remote));
      proxy.on('proxyReqWs', (req) => req.setHeader('origin', remote));
    },
  };
}

export default defineConfig(({ mode }) => ({
  cacheDir: process.env.VEKT_VITE_CACHE || undefined,
  plugins: [react(), tailwindcss(), ...(mode === 'ios' || mode === 'android' ? [nativeHtml()] : [])],
  build: {
    rolldownOptions: {
      output: {
        // Named vendor chunks keep their hashes across an app deploy, so phones don't re-download them.
        // No catch-all node_modules group: it would pull three.js out of the lazy Helix chunk into the first load.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// },
            { name: 'tanstack', test: /node_modules\/@tanstack\// },
            { name: 'motion', test: /node_modules\/(motion|motion-dom|motion-utils|framer-motion)\// },
            { name: 'gsap', test: /node_modules\/gsap\// },
            { name: 'zod', test: /node_modules\/zod\// },
          ],
        },
      },
    },
  },
  server: { proxy: { '/api': apiProxy(process.env.API_PROXY) } },
  test: { include: ['src/**/*.test.{ts,tsx}'] },
}));
