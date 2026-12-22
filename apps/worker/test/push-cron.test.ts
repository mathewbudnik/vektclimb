// The push sweep runs on its own cron trigger (D37 d), so a slow sweep can't hold up automated reports or the export prune.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { PUSH_CRON } from '../src/push/sweep';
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
  it('sweeps pushes on the push cron', async () => {
    await tick(PUSH_CRON);
    expect(pushSweep).toHaveBeenCalledExactlyOnceWith(f.env, NOW);
  });

  it('the main and sync crons no longer sweep pushes', async () => {
    await tick(MAIN_CRON);
    await tick(SYNC_CRON);
    expect(pushSweep).not.toHaveBeenCalled();
  });

  it('a failed sweep is logged, not thrown', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    pushSweep.mockRejectedValueOnce(new Error('d1'));
    await expect(tick(PUSH_CRON)).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('push sweep failed', expect.any(Error));
    error.mockRestore();
  });

  it('wrangler.jsonc declares the three distinct triggers', () => {
    const conf = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../wrangler.jsonc'), 'utf8');
    const crons = JSON.parse(/"crons":\s*(\[[^\]]*\])/.exec(conf)![1]!) as string[];
    expect(crons).toEqual([MAIN_CRON, SYNC_CRON, PUSH_CRON]);
    expect(new Set(crons).size).toBe(3);
  });
});
