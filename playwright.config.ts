import { defineConfig } from '@playwright/test';

// e2e specs live next to the web app and run against a production build (`vite preview`).
export default defineConfig({
  testDir: 'apps/web/e2e',
  outputDir: 'test-results',
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  // Every spec starts as a climber who already picked Silver Street; gym-select.spec.ts clears this to test the first-run question.
  use: {
    baseURL: 'http://localhost:4173',
    // Most specs were written with the Crew Map open, so they start as a climber who picked it. The app's own
    // first-visit default (Individual) is covered by log-anywhere.spec, which starts without that choice.
    storageState: {
      cookies: [],
      origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'vekt.gym', value: 'sst' }, { name: 'vekt:mapView', value: 'crew' }] }],
    },
  },
  // @perf tests depend on frame timing (a throttled CPU, or a tap timed into an animation), so they only mean
  // something with nothing else running: they live in their own projects, which wait for the rest and then run one at a time.
  projects: [
    { name: 'mobile', grepInvert: /@perf/, use: { viewport: { width: 390, height: 844 } } },
    { name: 'desktop', grepInvert: /@perf/, use: { viewport: { width: 1920, height: 1080 } } },
    { name: 'perf-desktop', grep: /@perf/, dependencies: ['mobile', 'desktop'], use: { viewport: { width: 1920, height: 1080 } } },
    { name: 'perf-mobile', grep: /@perf/, dependencies: ['perf-desktop'], use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: [
    {
      command: 'npm run build -w apps/web && npm run preview -w apps/web -- --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: !process.env.CI,
      // Crews, divisions and the feed are paused in a normal build (apps/web/src/parked.ts); the e2e build has them on.
      env: { VITE_EXTRAS_DEFAULT: '1' },
      timeout: 120_000,
    },
    // mastery-helix.spec.ts needs dev-only routes. A running dev server is reused: it serves the same code.
    // E2E_NO_DEV=1 leaves it out (the CI smoke set has no spec that needs it).
    ...(process.env.E2E_NO_DEV === '1' ? [] : [{ command: 'npm run dev -w apps/web -- --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: true, env: { VITE_EXTRAS_DEFAULT: '1' }, timeout: 120_000 }]),
  ],
});
