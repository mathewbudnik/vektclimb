// Setter access: only staff of a gym (or an owner) get in; admins manage staff.
import { beforeEach, describe, expect, it } from 'vitest';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
beforeEach(() => {
  f = setterFixture();
});

describe('setter access', () => {
  it('refuses signed-out requests', async () => {
    expect((await f.call('GET', '/api/setter/me')).status).toBe(401);
  });

  it('refuses a climber who is not on the staff', async () => {
    const c = await f.signIn('climber');
    const res = await f.call('GET', '/api/setter/gyms/sst/staff', undefined, c.cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'not_staff' });
    expect(await (await f.call('GET', '/api/setter/me', undefined, c.cookie)).json()).toMatchObject({ gyms: [] });
  });

  it('lets an owner in as admin at any gym', async () => {
    const o = await owner(f);
    const me = await (await f.call('GET', '/api/setter/me', undefined, o.cookie)).json();
    // the gym, and its practice copy as a card of its own
    expect(me.gyms).toEqual([{ slug: 'sst', name: 'SST', role: 'admin' }, { slug: 'sst-practice', name: 'SST (practice)', role: 'admin', practice: true }]);
    expect((await f.call('GET', '/api/setter/gyms/sst/staff', undefined, o.cookie)).status).toBe(200);
  });
});

describe('staff', () => {
  it('an admin adds a setter, who can then get in', async () => {
    const o = await owner(f);
    const s = await f.signIn('sam');
    const add = await f.call('POST', '/api/setter/gyms/sst/staff', { email: s.email.toUpperCase(), name: 'Sam', role: 'setter' }, o.cookie);
    expect(add.status).toBe(200);
    const me = await (await f.call('GET', '/api/setter/me', undefined, s.cookie)).json();
    // the gym, and its practice copy as a card of its own
    expect(me.gyms).toEqual([{ slug: 'sst', name: 'SST', role: 'setter' }, { slug: 'sst-practice', name: 'SST (practice)', role: 'setter', practice: true }]);
    const list = await (await f.call('GET', '/api/setter/gyms/sst/staff', undefined, s.cookie)).json();
    // the owner has a row of their own now (claims key on a staff id)
    expect(list).toEqual(expect.arrayContaining([expect.objectContaining({ email: s.email.toLowerCase(), name: 'Sam', role: 'setter', joined: true }), expect.objectContaining({ name: 'owner', role: 'admin' })]));
    expect(list).toHaveLength(2);
  });

  it('a setter cannot add staff', async () => {
    const s = await f.signIn('sam');
    f.addStaff(s.email, 'setter');
    const res = await f.call('POST', '/api/setter/gyms/sst/staff', { email: 'x@example.com', name: 'X', role: 'setter' }, s.cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'admin_only' });
  });

  it('removing a setter shuts them out; an admin cannot remove themselves', async () => {
    const a = await f.signIn('head');
    f.addStaff(a.email, 'admin');
    const s = await f.signIn('sam');
    f.addStaff(s.email, 'setter');
    const list = (await (await f.call('GET', '/api/setter/gyms/sst/staff', undefined, a.cookie)).json()) as { id: string; email: string }[];
    const sam = list.find((r) => r.email === s.email.toLowerCase())!;
    const head = list.find((r) => r.email === a.email.toLowerCase())!;
    expect((await f.call('DELETE', `/api/setter/gyms/sst/staff/${sam.id}`, undefined, a.cookie)).status).toBe(200);
    expect((await f.call('GET', '/api/setter/gyms/sst/staff', undefined, s.cookie)).status).toBe(403);
    const self = await f.call('DELETE', `/api/setter/gyms/sst/staff/${head.id}`, undefined, a.cookie);
    expect(self.status).toBe(400);
    expect(await self.json()).toEqual({ error: 'self' });
  });

  it('a second add of the same email updates the row instead of duplicating it', async () => {
    const o = await owner(f);
    await f.call('POST', '/api/setter/gyms/sst/staff', { email: 'a@example.com', name: 'A', role: 'setter' }, o.cookie);
    await f.call('POST', '/api/setter/gyms/sst/staff', { email: 'a@example.com', name: 'A', role: 'admin' }, o.cookie);
    const list = (await (await f.call('GET', '/api/setter/gyms/sst/staff', undefined, o.cookie)).json()) as { email: string; role: string }[];
    expect(list.filter((r) => r.email === 'a@example.com')).toEqual([expect.objectContaining({ role: 'admin', joined: false })]);
  });
});
