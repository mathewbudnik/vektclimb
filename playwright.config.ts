import { defineConfig } from '@playwright/test';

// e2e specs live next to the web app and run against a production build (`vite preview`).
// Other worktrees run e2e too, so a server already on the port is another session's build: the run refuses to start
// rather than test it. Pick a free port with E2E_PORT (and E2E_DEV_PORT); E2E_REUSE=1 reuses a server you started yourself.
const port = Number(process.env.E2E_PORT ?? 4173);
const devPort = Number(process.env.E2E_DEV_PORT ?? 5173);
const reuse = process.env.E2E_REUSE === '1';
const origin = `http://localhost:${port}`;
export default defineConfig({
  testDir: 'apps/web/e2e',
  outputDir: 'test-results',
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  // Every spec starts as a climber who already picked Silver Street; gym-select.spec.ts clears this to test the first-run question.
  use: {
    baseURL: origin,
    // Most specs were written with the Crew Map open, so they start as a climber who picked it. The app's own
    // first-visit default (Individual) is covered by log-anywhere.spec, which starts without that choice.
    storageState: {
      cookies: [],
      origins: [{ origin, localStorage: [{ name: 'vekt.gym', value: 'sst' }, { name: 'vekt:mapView', value: 'crew' }] }],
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
      command: `npm run build -w apps/web && npm run preview -w apps/web -- --port ${port} --strictPort`,
      url: origin,
      reuseExistingServer: reuse,
      // Crews, divisions and the feed are paused in a normal build (apps/web/src/parked.ts); the e2e build has them on.
      env: { VITE_EXTRAS_DEFAULT: '1' },
      timeout: 120_000,
    },
    // Only mastery-helix.spec.ts needs the dev server (dev-only routes), so it starts only with HELIX=1; without it that spec is skipped.
    ...(process.env.HELIX !== '1' ? [] : [{ command: `npm run dev -w apps/web -- --port ${devPort} --strictPort`, url: `http://localhost:${devPort}`, reuseExistingServer: reuse, env: { VITE_EXTRAS_DEFAULT: '1' }, timeout: 120_000 }]),
  ],
});
