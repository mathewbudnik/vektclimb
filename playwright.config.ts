import { defineConfig } from '@playwright/test';

// e2e specs live next to the web app and run against a production build (`vite preview`).
// Other worktrees run e2e too, so a server already on the port is another session's build: the run refuses to start
// rather than test it. Pick a free port with E2E_PORT (and E2E_DEV_PORT, E2E_OLD_PORT); E2E_REUSE=1 reuses a server you started yourself.
// Running one spec? Pass --project=mobile (or --project=old-mobile for a spec in OLD below): a bare run starts both
// production builds, live and old.
const port = Number(process.env.E2E_PORT ?? 4173);
const devPort = Number(process.env.E2E_DEV_PORT ?? 5173);
const oldPort = Number(process.env.E2E_OLD_PORT ?? port + 1);
const reuse = process.env.E2E_REUSE === '1';
const origin = `http://localhost:${port}`;
const oldOrigin = `http://localhost:${oldPort}`;

// The default projects (mobile, desktop) test the app climbers get: the live deploy's flags (map-first on, the card belt
// on, crews, divisions and the feed paused). The specs below need the old tab-bar shell, the paused extras or the setter
// map without the belt; they run in the `old-*` projects against a second build with the old flags (extras on, map-first
// and belt off), and go when the old shell does.
const OLD = [
  'beta.spec.ts', 'check-in.spec.ts', 'checklist.spec.ts', 'climb-timer.spec.ts', 'climber.spec.ts',
  'crew-map.spec.ts', 'crew.spec.ts', 'crown-line.spec.ts', 'delete-account.spec.ts', 'division-ranks.spec.ts',
  'dna.spec.ts', 'floor-screen.spec.ts', 'goal-streak.spec.ts', 'gym-page.spec.ts', 'gym-picker.spec.ts',
  'gym-select.spec.ts', 'icon-audit.spec.ts', 'import.spec.ts', 'inbox.spec.ts', 'lists.spec.ts', 'live.spec.ts',
  'log-anywhere.spec.ts', 'log.spec.ts', 'map.spec.ts', 'missing-climb.spec.ts', 'multi-gym-fixes.spec.ts',
  'notifications.spec.ts', 'person-menu.spec.ts', 'petal-log.spec.ts', 'privacy.spec.ts', 'profile.spec.ts',
  'sessions.spec.ts', 'setting-day.spec.ts', 'settings.spec.ts', 'shell.spec.ts', 'slice-shots.spec.ts',
  'spray-browse.spec.ts', 'spray-gym.spec.ts', 'spray-holds.spec.ts', 'spray-problems.spec.ts', 'spray-reset.spec.ts',
  'spray-social.spec.ts', 'spray.spec.ts', 'stack-perf.spec.ts', 'stack.spec.ts', 'stale-reload.spec.ts',
  'tag-step.spec.ts', 'theme-shots.spec.ts',
];
const oldMatch = OLD.map((f) => `**/${f}`);

// Every spec starts as a climber who already picked Silver Street; gym-select.spec.ts clears this to test the first-run question.
// Most specs were written with the Crew Map open, so they start as a climber who picked it. The app's own
// first-visit default (Individual) is covered by log-anywhere.spec, which starts without that choice.
const start = (o: string) => ({ cookies: [], origins: [{ origin: o, localStorage: [{ name: 'vekt.gym', value: 'sst' }, { name: 'vekt:mapView', value: 'crew' }] }] });
const phone = { width: 390, height: 844 };
const wide = { width: 1920, height: 1080 };
const old = { testMatch: oldMatch, use: { baseURL: oldOrigin, storageState: start(oldOrigin) } };

// A run that names only live projects (`npm run check`, the CI smoke) skips the old build.
// `--project=a`, and `--project a b` (every argument up to the next flag) both count.
const named = process.argv.flatMap((a, i, all) => {
  if (a.startsWith('--project=')) return [a.slice(10)];
  if (a !== '--project') return [];
  const rest = all.slice(i + 1);
  const end = rest.findIndex((x) => x.startsWith('-'));
  return rest.slice(0, end < 0 ? rest.length : end);
});
const wantOld = named.length === 0 || named.some((n) => n.startsWith('old') || n.startsWith('perf'));

export default defineConfig({
  testDir: 'apps/web/e2e',
  outputDir: 'test-results',
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: { baseURL: origin, storageState: start(origin) },
  // @perf tests depend on frame timing (a throttled CPU, or a tap timed into an animation), so they only mean
  // something with nothing else running: they live in their own projects, which wait for the rest and then run one at a time.
  projects: [
    { name: 'mobile', grepInvert: /@perf/, testIgnore: oldMatch, use: { viewport: phone } },
    { name: 'desktop', grepInvert: /@perf/, testIgnore: oldMatch, use: { viewport: wide } },
    { name: 'old-mobile', grepInvert: /@perf/, ...old, use: { ...old.use, viewport: phone } },
    { name: 'old-desktop', grepInvert: /@perf/, ...old, use: { ...old.use, viewport: wide } },
    { name: 'perf-desktop', grep: /@perf/, testIgnore: oldMatch, dependencies: ['mobile', 'desktop', 'old-mobile', 'old-desktop'], use: { viewport: wide } },
    { name: 'perf-mobile', grep: /@perf/, testIgnore: oldMatch, dependencies: ['perf-desktop'], use: { viewport: phone } },
    { name: 'old-perf-desktop', grep: /@perf/, ...old, dependencies: ['perf-mobile'], use: { ...old.use, viewport: wide } },
    { name: 'old-perf-mobile', grep: /@perf/, ...old, dependencies: ['old-perf-desktop'], use: { ...old.use, viewport: phone } },
  ],
  webServer: [
    {
      // The live deploy's flags: the same list live, staging and the phone builds read (tools/build-flags.sh).
      command: `. ./tools/build-flags.sh && npm run build -w apps/web && npm run preview -w apps/web -- --port ${port} --strictPort`,
      url: origin,
      reuseExistingServer: reuse,
      timeout: 120_000,
    },
    // The old-flag build, in its own folder so it does not overwrite the live one: crews, divisions and the feed on
    // (apps/web/src/parked.ts), map-first and the belt off.
    ...(!wantOld
      ? []
      : [
          {
            command: `npm run build -w apps/web -- --outDir dist-old && npm run preview -w apps/web -- --outDir dist-old --port ${oldPort} --strictPort`,
            url: oldOrigin,
            reuseExistingServer: reuse,
            env: { VITE_EXTRAS_DEFAULT: '1' },
            timeout: 120_000,
          },
        ]),
    // Only mastery-helix.spec.ts needs the dev server (dev-only routes), so it starts only with HELIX=1; without it that spec is skipped.
    ...(process.env.HELIX !== '1' ? [] : [{ command: `npm run dev -w apps/web -- --port ${devPort} --strictPort`, url: `http://localhost:${devPort}`, reuseExistingServer: reuse, env: { VITE_EXTRAS_DEFAULT: '1' }, timeout: 120_000 }]),
  ],
});
