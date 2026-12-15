// The profile agent's own Playwright config: the repo's specs (playwright.config.ts) against a production build served by
// `vite preview` on this agent's port only (5303), so no other agent's server on 4173 or 5173 answers for this build.
// Mobile project only; run spec files by exact path:
// npx playwright test -c docs/prototypes/glass-2026-12-14/scripts/profile-e2e.config.ts <spec paths> --project=mobile --workers=1 --no-deps
import { defineConfig } from '@playwright/test';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-profile';
const PORT = 5303;
const ORIGIN = `http://localhost:${PORT}`;
const CACHE = '/private/tmp/claude-501/s/093841890009/scratchpad/swarm/vite-profile';

export default defineConfig({
  testDir: `${ROOT}/apps/web/e2e`,
  outputDir: '/private/tmp/claude-501/s/093841890009/scratchpad/swarm/profile-test-results',
  reporter: [['list']],
  use: {
    baseURL: ORIGIN,
    storageState: {
      cookies: [],
      origins: [{ origin: ORIGIN, localStorage: [{ name: 'vekt.gym', value: 'sst' }, { name: 'vekt:mapView', value: 'crew' }] }],
    },
  },
  projects: [{ name: 'mobile', grepInvert: /@perf/, use: { viewport: { width: 390, height: 844 } } }],
  webServer: {
    command: `npm run build -w apps/web && npm run preview -w apps/web -- --port ${PORT} --strictPort`,
    cwd: ROOT,
    env: { VEKT_VITE_CACHE: CACHE },
    url: ORIGIN,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
