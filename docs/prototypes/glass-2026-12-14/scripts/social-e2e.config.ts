// The repo's Playwright config (playwright.config.ts) on this agent's own port, so another agent's server on 4173 or
// 5173 can't answer for this build: a production build served by `vite preview` on 5304, mobile project only.
// npx playwright test -c docs/prototypes/glass-2026-12-14/scripts/social-e2e.config.ts <spec paths> --project=mobile --workers=1 --no-deps
import { defineConfig } from '@playwright/test';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-social';
const PORT = 5304;
const ORIGIN = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: `${ROOT}/apps/web/e2e`,
  outputDir: '/private/tmp/claude-501/s/093841890009/scratchpad/swarm/social-test-results',
  reporter: [['list']],
  use: {
    baseURL: ORIGIN,
    storageState: {
      cookies: [],
      origins: [{ origin: ORIGIN, localStorage: [{ name: 'vekt.gym', value: 'sst' }, { name: 'vekt:mapView', value: 'crew' }] }],
    },
  },
  projects: [{ name: 'mobile', grepInvert: /@perf/, use: { viewport: { width: 390, height: 844 } } }],
  webServer: [
    {
      command: `npm run build -w apps/web && npm run preview -w apps/web -- --port ${PORT} --strictPort`,
      cwd: ROOT,
      env: { VEKT_VITE_CACHE: '/private/tmp/claude-501/s/093841890009/scratchpad/swarm/vite-social' },
      url: ORIGIN,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
