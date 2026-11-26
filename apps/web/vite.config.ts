import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { '/api': process.env.API_PROXY ?? 'http://localhost:8787' } },
  test: { include: ['src/**/*.test.{ts,tsx}'] },
});
