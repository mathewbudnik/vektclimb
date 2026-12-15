import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// The Ralph loop's e2e runs (scripts/ralph/RALPH.md): the same specs, on a port of their own, never reusing a server.
// The default config reuses whatever answers on 4173, which on this machine can be another worktree's build, so a
// spec would pass against the wrong code. Here a busy port fails the run instead.
//   npx playwright test -c playwright.ralph.config.ts apps/web/e2e/feed.spec.ts --project=mobile
// Specs that hard-code localhost:4173 (log-anywhere, crew-map, multi-gym-fixes) do not run under this config.
const PORT = 4401;
const ORIGIN = `http://localhost:${PORT}`;
const localStorage = base.use?.storageState && typeof base.use.storageState === 'object' ? base.use.storageState.origins[0]?.localStorage ?? [] : [];

export default defineConfig({
  ...base,
  outputDir: 'test-results/ralph',
  reporter: [['list']],
  workers: 2,
  use: { ...base.use, baseURL: ORIGIN, storageState: { cookies: [], origins: [{ origin: ORIGIN, localStorage }] } },
  webServer: [
    {
      command: `npm run build -w apps/web && npm run preview -w apps/web -- --port ${PORT} --strictPort`,
      url: ORIGIN,
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
