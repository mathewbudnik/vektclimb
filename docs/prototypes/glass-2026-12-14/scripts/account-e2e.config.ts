// The account agent's e2e run (glass swarm, 2026-12-14): the stock config's specs and starting state, on the phone
// project only, against a production build served on this agent's own port. Run from the worktree root:
// npx playwright test -c docs/prototypes/glass-2026-12-14/scripts/account-e2e.config.ts --workers=1 <spec paths>
import { defineConfig } from '@playwright/test';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-account';
const PORT = 5305;
const ORIGIN = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: `${ROOT}/apps/web/e2e`,
  outputDir: '/private/tmp/claude-501/s/093841890009/scratchpad/account-e2e-results',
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
    url: ORIGIN,
    reuseExistingServer: false,
    env: { ...process.env, VEKT_VITE_CACHE: '/private/tmp/claude-501/s/093841890009/scratchpad/swarm/vite-account' } as Record<string, string>,
    timeout: 180_000,
  },
});
