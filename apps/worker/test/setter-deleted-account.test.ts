// A deleted account (waiting out its 30 days) has no staff or owner access, by cookie or by Bearer; restoring brings it back.
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/index';
import { ORIGIN, OWNER, owner, setterFixture, type SetterFixture } from './setter-fixture';

const NATIVE = 'capacitor://localhost';
let f: SetterFixture;
let ip = 0;
beforeEach(() => {
  f = setterFixture();
});

/** A climber profile, so delete takes the 30-day path (an account with no profile is removed at once). */
const profile = async (cookie: string, name: string) =>
  expect((await f.call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie)).status).toBe(200);

/** Delete the account, then sign back in (delete signs out everywhere): the fresh session of a deleted account. */
async function deleteAndReturn(name: string, cookie: string) {
  expect((await f.call('POST', '/api/me/delete', undefined, cookie)).status).toBe(200);
  return f.signIn(name);
}

/** The iPhone app's sign-in: a Bearer token, no cookie. */
async function bearerOf(name: string): Promise<string> {
  const res = await app.request(
    `${ORIGIN}/api/auth/preview`,
    {
      method: 'POST',
      headers: { origin: NATIVE, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.2.${++ip % 250}` },
      body: JSON.stringify({ key: 'a'.repeat(32), name }),
    },
    f.env,
  );
  const token = res.headers.get('set-auth-token');
  if (!token) throw new Error('no bearer token');
  return `Bearer ${token}`;
}
const bearerCall = (method: string, path: string, authorization: string) =>
  app.request(`${ORIGIN}${path}`, { method, headers: { origin: NATIVE, authorization, 'cf-connecting-ip': `10.9.3.${++ip % 250}` } }, f.env);

describe('a deleted account on the setter team', () => {
  it('is refused with 403 deleted by cookie, and /setter/me lists no gyms', async () => {
    const s = await f.signIn('sam');
    await profile(s.cookie, 'Sam');
    f.addStaff(s.email, 'setter');
    expect((await f.call('GET', '/api/setter/gyms/sst/staff', undefined, s.cookie)).status).toBe(200);

    const back = await deleteAndReturn('sam', s.cookie);
    const res = await f.call('GET', '/api/setter/gyms/sst/staff', undefined, back.cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'deleted' });
    expect((await f.call('GET', '/api/setter/gyms/sst/notices', undefined, back.cookie)).status).toBe(403);
    // push settings and subscribe go through their own account check, not a gym's
    expect((await f.call('GET', '/api/setter/push/settings', undefined, back.cookie)).status).toBe(403);
    const me = await f.call('GET', '/api/setter/me', undefined, back.cookie);
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ gyms: [] });
    // the staff row itself is untouched
    expect(f.db.prepare('select count(*) n from setter_staff where email = ? and removed_at is null').get(s.email.toLowerCase())).toEqual({ n: 1 });
  });

  it('is refused with 403 deleted by Bearer (the iPhone app)', async () => {
    const s = await f.signIn('sam');
    await profile(s.cookie, 'Sam');
    f.addStaff(s.email, 'setter');
    await f.call('POST', '/api/me/delete', undefined, s.cookie);
    const authorization = await bearerOf('sam');
    const res = await bearerCall('GET', '/api/setter/gyms/sst/staff', authorization);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'deleted' });
    expect(await (await bearerCall('GET', '/api/setter/me', authorization)).json()).toMatchObject({ gyms: [] });
  });

  it('gets its access back on restore, with no other step', async () => {
    const s = await f.signIn('sam');
    await profile(s.cookie, 'Sam');
    f.addStaff(s.email, 'setter');
    const back = await deleteAndReturn('sam', s.cookie);
    expect((await f.call('GET', '/api/setter/gyms/sst/staff', undefined, back.cookie)).status).toBe(403);
    expect((await f.call('POST', '/api/me/restore', undefined, back.cookie)).status).toBe(200);
    expect((await f.call('GET', '/api/setter/gyms/sst/staff', undefined, back.cookie)).status).toBe(200);
    expect(await (await f.call('GET', '/api/setter/me', undefined, back.cookie)).json()).toMatchObject({ gyms: [{ slug: 'sst', role: 'setter' }] });
  });

  it('leaves a setter who is not deleted alone', async () => {
    const s = await f.signIn('sam');
    await profile(s.cookie, 'Sam');
    f.addStaff(s.email, 'setter');
    const other = await f.signIn('kim');
    await profile(other.cookie, 'Kim');
    await deleteAndReturn('kim', other.cookie);
    expect((await f.call('GET', '/api/setter/gyms/sst/staff', undefined, s.cookie)).status).toBe(200);
  });
});

describe('a deleted owner', () => {
  it('cannot reach owner-only routes and gets no staff row made for it', async () => {
    const o = await owner(f);
    await profile(o.cookie, 'Owner');
    const back = await deleteAndReturn(OWNER, o.cookie);
    const email = o.email.toLowerCase();

    const adopt = await f.call('POST', '/api/setter/gyms/sst/adopt', {}, back.cookie);
    expect(adopt.status).toBe(403);
    expect(await adopt.json()).toEqual({ error: 'deleted' });
    // Send to Plastic's way in answers as it does for anyone who is not an owner
    expect((await f.call('GET', '/api/setter/gyms/sst/plastic', undefined, back.cookie)).status).toBe(404);
    expect((await f.call('GET', '/api/admin/reports', undefined, back.cookie)).status).toBe(404);
    expect(await (await f.call('GET', '/api/setter/me', undefined, back.cookie)).json()).toMatchObject({ gyms: [] });
    expect(f.db.prepare('select count(*) n from setter_staff where email = ?').get(email)).toEqual({ n: 0 });

    expect((await f.call('POST', '/api/me/restore', undefined, back.cookie)).status).toBe(200);
    expect((await f.call('GET', '/api/setter/gyms/sst/plastic', undefined, back.cookie)).status).toBe(200);
    expect((await f.call('GET', '/api/admin/reports', undefined, back.cookie)).status).toBe(200);
  });
});
