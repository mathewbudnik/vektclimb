// The push sweep is the main tick's last step, so a slow sweep can't hold up automated reports or the export prune
// (D37 d). It had its own trigger for a day: the account's plan has no room for a third, and live refused it.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { SYNC_CRON } from '../src/sync/scheduled';
import { fixture, type Fixture } from './sets-fixture';

const { pushSweep } = vi.hoisted(() => ({ pushSweep: vi.fn() }));
vi.mock('../src/push/sweep', async (orig) => ({ ...(await orig<typeof import('../src/push/sweep')>()), pushSweep }));

const NOW = Date.UTC(2026, 10, 25, 18);
const MAIN_CRON = '*/10 * * * *';
let f: Fixture;

beforeEach(() => {
  f = fixture();
  pushSweep.mockReset();
  pushSweep.mockResolvedValue({ players: 0, sent: 0 });
});

const tick = (cron: string) => worker.scheduled!({ cron, scheduledTime: NOW } as ScheduledController, f.env, {} as ExecutionContext);

describe('push cron', () => {
  it('sweeps pushes on the main tick, after everything else', async () => {
    const prune = vi.spyOn(f.env.DB, 'prepare');
    await tick(MAIN_CRON);
    expect(pushSweep).toHaveBeenCalledExactlyOnceWith(f.env, NOW);
    expect(pushSweep.mock.invocationCallOrder[0]!).toBeGreaterThan(prune.mock.invocationCallOrder.at(-1)!);
  });

  it('the sync cron does not sweep pushes', async () => {
    await tick(SYNC_CRON);
    expect(pushSweep).not.toHaveBeenCalled();
  });

  it('a failed sweep is logged, not thrown', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    pushSweep.mockRejectedValueOnce(new Error('d1'));
    await expect(tick(MAIN_CRON)).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('push sweep failed', expect.any(Error));
    error.mockRestore();
  });

  it('wrangler.jsonc declares the two triggers', () => {
    const conf = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../wrangler.jsonc'), 'utf8');
    const crons = JSON.parse(/"crons":\s*(\[[^\]]*\])/.exec(conf)![1]!) as string[];
    expect(crons).toEqual([MAIN_CRON, SYNC_CRON]);
  });
});
