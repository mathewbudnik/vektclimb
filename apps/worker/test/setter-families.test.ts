// Colour families and the hard-to-tell-apart pairs.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { DAY, NOW, addMemorial } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
});

const colors = async () => (await (await f.call('GET', '/api/setter/gyms/sst/colors', undefined, cookie)).json()) as { id: string; name: string; family: string }[];
const clashes = async () => (await f.call('GET', '/api/setter/gyms/sst/clashes', undefined, cookie)).json();
const add = async (name: string, hex: string) => {
  const list = await (await f.call('POST', '/api/setter/gyms/sst/colors', { name, hex }, cookie)).json();
  return list.find((c: { name: string }) => c.name === name).id as string;
};

describe('adopting a gym', () => {
  it('gives colours a family by name and seeds one red/green pair', async () => {
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 70 * DAY})`);
    f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, set_at, style_tags_json, is_feature) values
      ('c1', 's1', 'p1', 0, 1, 1, 'V4', 4, '#fc0d1b', '#fc0d1b', ${NOW}, '[]', 0),
      ('c2', 's1', 'p2', 1, 1, 1, 'V4', 4, '#389867', '#389867', ${NOW}, '[]', 0),
      ('c3', 's1', 'p3', 2, 1, 1, 'V4', 4, '#ffffff', '#ffffff', ${NOW}, '[]', 0)`);
    expect((await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie)).status).toBe(200);
    const list = await colors();
    expect(Object.fromEntries(list.map((c) => [c.name, c.family]))).toEqual({ Red: 'warm', Green: 'cool', White: 'neutral' });
    const red = list.find((c) => c.name === 'Red')!.id;
    const green = list.find((c) => c.name === 'Green')!.id;
    expect(await clashes()).toEqual([{ a: [red, green].sort()[0], b: [red, green].sort()[1], reason: 'red-green' }]);
  });
});

describe('the red/green seed', () => {
  it('never pairs a colour named both red and green with itself, on adoption or in migration 0037', async () => {
    const both = await add('Red Green', '#884400');
    expect((await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie)).status).toBe(200);
    expect(await clashes()).toEqual([]);
    const seed = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../migrations/0037_setter_colour_families.sql'), 'utf8').split('--> statement-breakpoint').at(-1)!;
    f.db.exec(seed);
    expect(await clashes()).toEqual([]);
    const green = await add('Green', '#389867');
    f.db.exec(seed);
    expect(await clashes()).toEqual([{ a: [both, green].sort()[0], b: [both, green].sort()[1], reason: 'red-green' }]);
  });
});

describe('colour family', () => {
  it('defaults from the name and can be set', async () => {
    const blue = await add('Blue', '#376bfb');
    await add('Ivory', '#fffff0');
    expect((await colors()).map((c) => [c.name, c.family])).toEqual([['Blue', 'cool'], ['Ivory', 'neutral']]);
    await f.call('PUT', `/api/setter/gyms/sst/colors/${blue}`, { name: 'Blue', hex: '#376bfb', family: 'warm' }, cookie);
    expect((await colors()).find((c) => c.id === blue)!.family).toBe('warm');
  });

  it('an edit that leaves family out keeps the stored one', async () => {
    const blue = await add('Blue', '#376bfb');
    await f.call('PUT', `/api/setter/gyms/sst/colors/${blue}`, { name: 'Blue', hex: '#376bfb', family: 'warm' }, cookie);
    expect((await f.call('PUT', `/api/setter/gyms/sst/colors/${blue}`, { name: 'Navy', hex: '#000080' }, cookie)).status).toBe(200);
    expect((await colors()).find((c) => c.id === blue)).toMatchObject({ name: 'Navy', family: 'warm' });
  });
});

describe('clashes', () => {
  it('only an admin can add one, and a pair is stored once', async () => {
    const a = await add('Red', '#fc0d1b');
    const b = await add('Green', '#389867');
    const s = await f.signIn('sam');
    f.addStaff(s.email, 'setter');
    expect((await f.call('POST', '/api/setter/gyms/sst/clashes', { a, b }, s.cookie)).status).toBe(403);
    expect((await f.call('GET', '/api/setter/gyms/sst/clashes', undefined, s.cookie)).status).toBe(200);
    const added = await f.call('POST', '/api/setter/gyms/sst/clashes', { a, b }, cookie);
    expect(added.status).toBe(200);
    expect(await added.json()).toEqual(await clashes()); // POST, DELETE and GET answer the same shape
    expect((await f.call('POST', '/api/setter/gyms/sst/clashes', { a, b }, cookie)).status).toBe(200);
    expect((await f.call('POST', '/api/setter/gyms/sst/clashes', { a: b, b: a }, cookie)).status).toBe(200);
    const [lo, hi] = [a, b].sort();
    expect(await clashes()).toEqual([{ a: lo, b: hi, reason: 'red-green' }]);
    const removed = await f.call('DELETE', '/api/setter/gyms/sst/clashes', { a: hi, b: lo }, cookie);
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual([]);
    expect(await clashes()).toEqual([]);
  });

  it('refuses another gym\'s colour, the same colour twice', async () => {
    const a = await add('Red', '#fc0d1b');
    addMemorial(f.db);
    f.db.exec(`insert into setter_colors (id, gym_id, name, hex, sort) values ('other', 'memorial', 'Green', '#389867', 0)`);
    const res = await f.call('POST', '/api/setter/gyms/sst/clashes', { a, b: 'other' }, cookie);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'color_not_found' });
    expect((await f.call('POST', '/api/setter/gyms/sst/clashes', { a, b: a }, cookie)).status).toBe(400);
  });
});

describe('adopting a gym whose colours the old table did not know', () => {
  it('names Memorial\'s ten colours from how they look, with families and one red/green pair', async () => {
    addMemorial(f.db);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('ms1', 'memorial-w1', 'turf', ${NOW - 70 * DAY})`);
    const hexes = ['#35b0df', '#ffe674', '#42df35', '#ff3ae8', '#aaf0d1', '#b020f4', '#e60000', '#9e9e9e', '#262626', '#e6e6e6'];
    f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, set_at, style_tags_json, is_feature) values
      ${hexes.map((h, i) => `('mc${i}', 'ms1', 'mp${i}', ${i}, 1, 1, 'V4', 4, '${h}', '${h}', ${NOW}, '[]', 0)`).join(',')}`);
    expect((await f.call('POST', '/api/setter/gyms/memorial/adopt', {}, cookie)).status).toBe(200);
    const list = (await (await f.call('GET', '/api/setter/gyms/memorial/colors', undefined, cookie)).json()) as { id: string; name: string; family: string }[];
    expect(Object.fromEntries(list.map((c) => [c.name, c.family]))).toEqual({
      'Light blue': 'cool', Yellow: 'warm', Green: 'cool', Pink: 'warm', Mint: 'cool', Purple: 'cool', Red: 'warm', Grey: 'neutral', Black: 'neutral', White: 'neutral',
    });
    expect(list.some((c) => c.name.startsWith('Colour '))).toBe(false);
    const clashes = (await (await f.call('GET', '/api/setter/gyms/memorial/clashes', undefined, cookie)).json()) as { a: string; b: string }[];
    const red = list.find((c) => c.name === 'Red')!.id;
    const green = list.find((c) => c.name === 'Green')!.id;
    expect(clashes).toEqual([{ a: [red, green].sort()[0], b: [red, green].sort()[1], reason: 'red-green' }]);
  });

  it('numbers two colours that get the same name', async () => {
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 70 * DAY})`);
    f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, set_at, style_tags_json, is_feature) values
      ('c1', 's1', 'p1', 0, 1, 1, 'V4', 4, '#389867', '#389867', ${NOW}, '[]', 0),
      ('c2', 's1', 'p2', 1, 1, 1, 'V4', 4, '#42df35', '#42df35', ${NOW}, '[]', 0)`);
    expect((await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie)).status).toBe(200);
    expect((await colors()).map((c) => c.name).sort()).toEqual(['Green', 'Green 2']);
  });
});
