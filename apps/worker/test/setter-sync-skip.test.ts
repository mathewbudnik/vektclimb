// A gym run in VEKT (setter_gyms.run_by_vekt) is never read from Plastic.
import { expect, it, vi } from 'vitest';
import { gymOnTurn, syncTurn } from '../src/sync/scheduled';
import { fixture, NOW } from './sets-fixture';

it('skips a VEKT-run gym without calling Plastic', async () => {
  const f = fixture();
  f.env.PLASTIC_REFRESH_TOKEN = 'secret';
  let at = Math.ceil(NOW / 1_800_000) * 1_800_000;
  while (gymOnTurn(at).slug !== 'sst') at += 1_800_000;
  f.db.exec("update walls set source_id = '10' where id = 'w1'");
  f.db.exec("insert into setter_gyms (gym_id, run_by_vekt, adopted_at) values ('sst', 1, 0)");
  const fetch = vi.fn();
  expect(await syncTurn(f.env, at, { fetch, gapMs: 0 })).toEqual({ slug: 'sst', outcome: 'vekt' });
  expect(fetch).not.toHaveBeenCalled();
});
