// Contacts: the people who would get a gym's automated reports. Admin-only, since they hold personal data.
import { beforeEach, describe, expect, it } from 'vitest';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

const PATH = '/api/setter/gyms/sst/contacts';
let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
});

const add = (body: unknown, as = cookie) => f.call('POST', PATH, body, as);
const list = async (as = cookie) => (await (await f.call('GET', PATH, undefined, as)).json()).contacts;

describe('contacts', () => {
  it('lists nothing for a gym with no contacts', async () => {
    const res = await f.call('GET', PATH, undefined, cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ contacts: [] });
  });

  it('adds, lists by first name, edits and deletes', async () => {
    const zed = await (await add({ firstName: 'Zed', lastName: '', email: 'Zed@Example.com', role: 'Owner' })).json();
    expect(zed.email).toBe('zed@example.com');
    const amy = await (await add({ firstName: 'Amy', lastName: 'Lee', email: 'amy@example.com', role: 'Manager' })).json();
    expect((await list()).map((c: { firstName: string }) => c.firstName)).toEqual(['Amy', 'Zed']);

    const put = await f.call('PUT', `/api/setter/contacts/${amy.id}`, { firstName: 'Amy', lastName: 'Lopez', email: 'AMY@example.com', role: '' }, cookie);
    expect(put.status).toBe(200);
    expect(await put.json()).toEqual({ id: amy.id, firstName: 'Amy', lastName: 'Lopez', email: 'amy@example.com', role: '' });

    expect((await f.call('DELETE', `/api/setter/contacts/${amy.id}`, undefined, cookie)).status).toBe(200);
    expect((await list()).map((c: { id: string }) => c.id)).toEqual([zed.id]);
    expect(f.db.prepare('select count(*) as n from setter_contacts where id = ?').get(amy.id)).toEqual({ n: 0 });
  });

  it('refuses the same email in another letter case with 409 email_taken, on add and on edit', async () => {
    await add({ firstName: 'Sam', lastName: '', email: 'sam@x.com', role: '' });
    const dup = await add({ firstName: 'Sam', lastName: 'Two', email: 'Sam@x.com', role: '' });
    expect(dup.status).toBe(409);
    expect(await dup.json()).toEqual({ error: 'email_taken' });
    const other = await (await add({ firstName: 'Ola', lastName: '', email: 'ola@x.com', role: '' })).json();
    const edit = await f.call('PUT', `/api/setter/contacts/${other.id}`, { firstName: 'Ola', lastName: '', email: 'SAM@x.com', role: '' }, cookie);
    expect(edit.status).toBe(409);
    // Saving a contact with its own email is fine.
    expect((await f.call('PUT', `/api/setter/contacts/${other.id}`, { firstName: 'Olga', lastName: '', email: 'OLA@x.com', role: '' }, cookie)).status).toBe(200);
  });

  it('refuses a bad email or an empty first name', async () => {
    expect((await add({ firstName: 'A', lastName: '', email: 'nope', role: '' })).status).toBe(400);
    expect((await add({ firstName: '  ', lastName: '', email: 'a@x.com', role: '' })).status).toBe(400);
  });

  it('keeps a setter out of every contacts route', async () => {
    const s = await f.signIn('Sam');
    f.addStaff(s.email, 'setter');
    const c = await (await add({ firstName: 'Amy', lastName: '', email: 'amy@x.com', role: '' })).json();
    const body = { firstName: 'Amy', lastName: '', email: 'amy@x.com', role: '' };
    expect((await f.call('GET', PATH, undefined, s.cookie)).status).toBe(403);
    expect((await add(body, s.cookie)).status).toBe(403);
    expect((await f.call('PUT', `/api/setter/contacts/${c.id}`, body, s.cookie)).status).toBe(403);
    expect((await f.call('DELETE', `/api/setter/contacts/${c.id}`, undefined, s.cookie)).status).toBe(403);
  });

  it('removes a deleted contact from the report configs it was on', async () => {
    const a = await (await add({ firstName: 'Amy', lastName: '', email: 'amy@x.com', role: '' })).json();
    const b = await (await add({ firstName: 'Bo', lastName: '', email: 'bo@x.com', role: '' })).json();
    f.db.prepare(`insert into setter_report_configs (id, gym_id, name, period, created_at) values ('cfg', 'sst', 'Monthly', 'month', 0)`).run();
    for (const id of [a.id, b.id]) f.db.prepare(`insert into setter_report_config_contacts (config_id, contact_id) values ('cfg', ?)`).run(id);
    expect((await f.call('DELETE', `/api/setter/contacts/${a.id}`, undefined, cookie)).status).toBe(200);
    expect(f.db.prepare('select contact_id from setter_report_config_contacts').all()).toEqual([{ contact_id: b.id }]);
  });

  it('answers 404 for a contact that is not there', async () => {
    expect((await f.call('DELETE', '/api/setter/contacts/nope', undefined, cookie)).status).toBe(404);
    expect((await f.call('PUT', '/api/setter/contacts/nope', { firstName: 'A', lastName: '', email: 'a@x.com', role: '' }, cookie)).status).toBe(404);
  });
});
