import { defineConfig } from '@playwright/test';

// e2e specs live next to the web app and run against a production build (`vite preview`).
export default defineConfig({
  testDir: 'apps/web/e2e',
  outputDir: 'test-results',
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: { baseURL: 'http://localhost:4173' },
  projects: [
    { name: 'mobile', use: { viewport: { width: 390, height: 844 } } },
    { name: 'desktop', use: { viewport: { width: 1920, height: 1080 } } },
  ],
  webServer: {
    command: 'npm run build -w apps/web && npm run preview -w apps/web -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
