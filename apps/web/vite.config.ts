import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
  server: { proxy: { '/api': process.env.API_PROXY ?? 'http://localhost:8787' } },
  test: { include: ['src/**/*.test.{ts,tsx}'] },
});
