// The gym agent's own Playwright config (2026-12-14): the repo's specs against a production build served on this agent's
// port only (5306), never another agent's server. Run one spec file at a time, by exact path:
// npx playwright test -c docs/prototypes/glass-2026-12-14/scripts/gym-e2e.config.mjs apps/web/e2e/spray.spec.ts --project=mobile --workers=1 --no-deps
import { defineConfig } from '@playwright/test';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-gym';
const PORT = 5306;
const CACHE = '/private/tmp/claude-501/s/093841890009/scratchpad/swarm/vite-gym';

export default defineConfig({
  testDir: `${ROOT}/apps/web/e2e`,
  outputDir: '/private/tmp/claude-501/s/093841890009/scratchpad/swarm/gym-test-results',
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    storageState: {
      cookies: [],
      origins: [{ origin: `http://localhost:${PORT}`, localStorage: [{ name: 'vekt.gym', value: 'sst' }, { name: 'vekt:mapView', value: 'crew' }] }],
    },
  },
  projects: [{ name: 'mobile', grepInvert: /@perf/, use: { viewport: { width: 390, height: 844 } } }],
  webServer: {
    command: `VEKT_VITE_CACHE=${CACHE} npm run build -w apps/web && VEKT_VITE_CACHE=${CACHE} npm run preview -w apps/web -- --port ${PORT} --strictPort`,
    cwd: ROOT,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
