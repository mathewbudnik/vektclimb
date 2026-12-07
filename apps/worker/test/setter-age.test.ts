// Each wall's age (whole local days since its current set went up) and rotation ride on the day, wall and calendar reads, for the age chip.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DAY, NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

const API = '/api/setter';
let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = setterFixture();
  cookie = (await owner(f)).cookie;
});
afterEach(() => vi.useRealTimers());

/** w1 has a set up for 70 days and its own 12-week rotation; w2 has one up for 10 days on the gym's 8; `second` false leaves w2 with nothing up. */
const arrange = async (second = true) => {
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 70 * DAY})`);
  if (second) f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s2', 'w2', 'turf', ${NOW - 10 * DAY})`);
  expect((await f.call('POST', `${API}/gyms/sst/adopt`, {}, cookie)).status).toBe(200);
  f.db.exec(`update setter_sets set set_date = ${NOW - 70 * DAY} where wall_id = 'w1'`);
  if (second) f.db.exec(`update setter_sets set set_date = ${NOW - 10 * DAY} where wall_id = 'w2'`);
  expect((await f.call('PUT', `${API}/walls/w1/settings`, { rotationWeeks: 12, stretchSize: 4 }, cookie)).status).toBe(200);
};

describe('age and rotation on the reads', () => {
  it('the day read: a wall with its own rotation, one on the gym’s, and one with nothing up', async () => {
    await arrange();
    const today = (await f.call('GET', `${API}/gyms/sst/due`, undefined, cookie).then((r) => r.json())).today;
    const walls = (await f.call('GET', `${API}/gyms/sst/day/${today}`, undefined, cookie).then((r) => r.json())).walls;
    expect(walls.find((w: { id: string }) => w.id === 'w1')).toMatchObject({ ageDays: 70, rotationWeeks: 12 });
    expect(walls.find((w: { id: string }) => w.id === 'w2')).toMatchObject({ ageDays: 10, rotationWeeks: 8 });
  });

  it('the day read: nothing up is null', async () => {
    await arrange(false);
    const today = (await f.call('GET', `${API}/gyms/sst/due`, undefined, cookie).then((r) => r.json())).today;
    const walls = (await f.call('GET', `${API}/gyms/sst/day/${today}`, undefined, cookie).then((r) => r.json())).walls;
    expect(walls.find((w: { id: string }) => w.id === 'w2')).toMatchObject({ ageDays: null, rotationWeeks: 8 });
  });

  it('the wall read: own rotation, the gym’s, and nothing up', async () => {
    await arrange(false);
    const read = async (id: string) => (await f.call('GET', `${API}/walls/${id}`, undefined, cookie)).json();
    expect(await read('w1')).toMatchObject({ ageDays: 70, rotationWeeks: 12 });
    expect(await read('w2')).toMatchObject({ ageDays: null, rotationWeeks: 8 });
  });

  it('the calendar read: due walls carry age and rotation', async () => {
    await arrange();
    const cal = await f.call('GET', `${API}/gyms/sst/calendar?from=2026-11-15&to=2027-01-07`, undefined, cookie).then((r) => r.json());
    const due = cal.days.flatMap((d: { dueWalls: { id: string }[] }) => d.dueWalls);
    expect(due.find((w: { id: string }) => w.id === 'w1')).toMatchObject({ ageDays: 70, rotationWeeks: 12 });
    expect(due.find((w: { id: string }) => w.id === 'w2')).toMatchObject({ ageDays: 10, rotationWeeks: 8 });
  });
});
