// The gym info menu: KAYA's gym menu, edited by admins, read by staff.
import { beforeEach, describe, expect, it } from 'vitest';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

const PATH = '/api/setter/gyms/sst/gym-menu';
let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
});

const put = (body: unknown, as = cookie) => f.call('PUT', PATH, body, as);
const link = (n: number) => ({ id: `i${n}`, kind: 'custom', title: `Item ${n}`, body: { type: 'link', url: 'https://example.com/x' } });

describe('the gym menu', () => {
  it('reads as an empty menu when nothing is saved, and an admin\'s save round-trips', async () => {
    expect(await (await f.call('GET', PATH, undefined, cookie)).json()).toEqual({ items: [] });
    const menu = {
      items: [
        { id: 'a', kind: 'hours', title: 'Hours & Info', body: { type: 'text', text: 'Open 6am to 10pm.' } },
        { id: 'b', kind: 'waiver', title: 'Waiver', body: { type: 'link', url: 'https://example.com/waiver' } },
        { id: 'c', kind: 'classes', title: 'Classes', body: { type: 'submenu', items: [{ title: 'Intro', body: { type: 'text', text: 'Saturdays' } }, { title: 'Youth', body: { type: 'link', url: 'https://example.com/youth' } }] } },
      ],
    };
    const res = await put(menu);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(menu);
    expect(await (await f.call('GET', PATH, undefined, cookie)).json()).toEqual(menu);
  });

  it('lets a setter read the menu but not change it', async () => {
    const s = await f.signIn('Sam');
    f.addStaff(s.email, 'setter');
    expect((await put({ items: [link(1)] }, s.cookie)).status).toBe(403);
    expect((await f.call('GET', PATH, undefined, s.cookie)).status).toBe(200);
  });

  it('reads a bad saved value as an empty menu', async () => {
    f.db.prepare(`insert into setter_gyms (gym_id, gym_menu_json) values ('sst', '{nope')`).run();
    expect(await (await f.call('GET', PATH, undefined, cookie)).json()).toEqual({ items: [] });
  });

  it('refuses an http link, an 11th item and a submenu inside a submenu', async () => {
    expect((await put({ items: [{ ...link(1), body: { type: 'link', url: 'http://example.com' } }] })).status).toBe(400);
    expect((await put({ items: Array.from({ length: 11 }, (_, i) => link(i)) })).status).toBe(400);
    expect((await put({ items: Array.from({ length: 10 }, (_, i) => link(i)) })).status).toBe(200);
    const nested = { id: 'n', kind: 'custom', title: 'N', body: { type: 'submenu', items: [{ title: 'Deep', body: { type: 'submenu', items: [{ title: 'x', body: { type: 'text', text: 'y' } }] } }] } };
    expect((await put({ items: [nested] })).status).toBe(400);
  });

  it('refuses a link that is not a real https address, and accepts one that is', async () => {
    const withUrl = (url: string) => ({ items: [{ ...link(1), body: { type: 'link', url } }] });
    expect((await put(withUrl('https://http://x.com/a'))).status).toBe(400);
    expect((await put(withUrl('https://localhost'))).status).toBe(400);
    expect((await put(withUrl('https://momentumclimbing.com/waiver'))).status).toBe(200);
  });

  it('refuses an empty or over-long title and text', async () => {
    expect((await put({ items: [{ ...link(1), title: '   ' }] })).status).toBe(400);
    expect((await put({ items: [{ ...link(1), title: 'x'.repeat(41) }] })).status).toBe(400);
    expect((await put({ items: [{ ...link(1), body: { type: 'text', text: 'x'.repeat(2001) } }] })).status).toBe(400);
  });
});
