// A gym's tags (Plastic's Settings → Tags): the 18 built-in skills plus the gym's own, in groups, each with a colour and icon.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { BUILTIN_TAGS, type SetterTag } from '@vekt/shared';
import { addMemorial } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
});

const TAGS = '/api/setter/gyms/sst/tags';
const list = async (c = cookie): Promise<SetterTag[]> => (await f.call('GET', TAGS, undefined, c)).json();
const league = { name: 'League Boulder', type: 'general', color: '#aa2200', icon: 'star' };

describe('listing tags', () => {
  it('gives every gym the 18 built-ins, under the skill ids climbs already store', async () => {
    const tags = await list();
    expect(tags).toHaveLength(18);
    expect(tags.map((t) => t.key).sort()).toEqual(BUILTIN_TAGS.map((t) => t.key).sort());
    expect(tags.every((t) => t.builtin && !t.retired)).toBe(true);
    expect(tags.find((t) => t.key === 'holds-crimp')).toMatchObject({ name: 'Crimp', type: 'grip' });
  });

  it('is open to setters; changes are admin-only', async () => {
    const setter = await f.signIn('sam');
    f.addStaff(setter.email, 'setter');
    expect(await list(setter.cookie)).toHaveLength(18);
    expect((await f.call('POST', TAGS, league, setter.cookie)).status).toBe(403);
    const crimp = (await list()).find((t) => t.key === 'holds-crimp')!;
    expect((await f.call('PUT', `${TAGS}/${crimp.id}`, { ...league, name: 'Crimp', type: 'grip' }, setter.cookie)).status).toBe(403);
  });

  it('reads the tag list in one query once the built-ins are there (audit S15)', async () => {
    await list();
    const real = f.env.DB.prepare.bind(f.env.DB);
    const seen: string[] = [];
    f.env.DB.prepare = ((sql: string) => (sql.includes('setter_tags') && seen.push(sql), real(sql))) as typeof f.env.DB.prepare;
    const tags = await list();
    f.env.DB.prepare = real;
    expect(tags).toHaveLength(18);
    expect(seen).toHaveLength(1);
  });

  it('keeps each gym to its own tags', async () => {
    addMemorial(f.db);
    await f.call('POST', TAGS, league, cookie);
    const memorial = (await (await f.call('GET', '/api/setter/gyms/memorial/tags', undefined, cookie)).json()) as SetterTag[];
    expect(memorial.map((t) => t.name)).not.toContain('League Boulder');
    expect(memorial).toHaveLength(18);
  });
});

describe('adding a tag', () => {
  it('adds League Boulder with its group, colour and icon, under a key no rename can change', async () => {
    const res = await f.call('POST', TAGS, league, cookie);
    expect(res.status).toBe(200);
    const added = ((await res.json()) as SetterTag[]).find((t) => t.name === 'League Boulder')!;
    expect(added).toMatchObject({ type: 'general', color: '#aa2200', icon: 'star', builtin: false, retired: false });
    expect(added.key).toMatch(/^tag-/);
    await f.call('PUT', `${TAGS}/${added.id}`, { ...league, name: 'League' }, cookie);
    expect((await list()).find((t) => t.id === added.id)).toMatchObject({ key: added.key, name: 'League' });
  });

  it('refuses a name already in use, in any case', async () => {
    await f.call('POST', TAGS, league, cookie);
    const again = await f.call('POST', TAGS, { ...league, name: 'league boulder' }, cookie);
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: 'name_taken' });
    expect((await f.call('POST', TAGS, { ...league, name: 'crimp' }, cookie)).status).toBe(409);
  });

  it('refuses a second live tag of the same name even when two setters pass the check at once (audit S7)', async () => {
    // Both requests read "no such name" before either writes: the check is skipped, the unique index decides.
    const real = f.env.DB.prepare.bind(f.env.DB);
    f.env.DB.prepare = ((sql: string) => {
      const stmt = real(sql);
      if (!sql.includes('lower(name) = lower(?)')) return stmt;
      return { bind: () => ({ first: async () => null }) } as unknown as D1PreparedStatement;
    }) as typeof f.env.DB.prepare;
    expect((await f.call('POST', TAGS, league, cookie)).status).toBe(200);
    const again = await f.call('POST', TAGS, { ...league, name: 'LEAGUE boulder' }, cookie);
    const other = ((await (await f.call('POST', TAGS, { ...league, name: 'Comp' }, cookie)).json()) as SetterTag[]).find((t) => t.name === 'Comp')!;
    const rename = await f.call('PUT', `${TAGS}/${other.id}`, { ...league, name: 'league boulder' }, cookie);
    f.env.DB.prepare = real;
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: 'name_taken' });
    expect(rename.status).toBe(409);
    expect(await rename.json()).toEqual({ error: 'name_taken' });
    expect((await list()).filter((t) => t.name.toLowerCase() === 'league boulder')).toHaveLength(1);
  });

  it('refuses a bad body', async () => {
    expect((await f.call('POST', TAGS, { ...league, icon: 'rocket' }, cookie)).status).toBe(400);
  });
});

describe('editing a tag', () => {
  it('lets a built-in change colour and icon but not its name or group', async () => {
    const crimp = (await list()).find((t) => t.key === 'holds-crimp')!;
    const ok = await f.call('PUT', `${TAGS}/${crimp.id}`, { name: 'Crimp', type: 'grip', color: '#123456', icon: 'bolt' }, cookie);
    expect(ok.status).toBe(200);
    expect((await list()).find((t) => t.id === crimp.id)).toMatchObject({ color: '#123456', icon: 'bolt', name: 'Crimp' });
    const renamed = await f.call('PUT', `${TAGS}/${crimp.id}`, { name: 'Crimps', type: 'grip', color: '#123456', icon: 'bolt' }, cookie);
    expect(renamed.status).toBe(409);
    expect(await renamed.json()).toEqual({ error: 'builtin_fixed' });
    expect((await f.call('PUT', `${TAGS}/${crimp.id}`, { name: 'Crimp', type: 'style', color: '#123456', icon: 'bolt' }, cookie)).status).toBe(409);
  });

  it('answers 404 for another gym’s tag', async () => {
    addMemorial(f.db);
    const theirs = ((await (await f.call('GET', '/api/setter/gyms/memorial/tags', undefined, cookie)).json()) as SetterTag[])[0]!;
    expect((await f.call('PUT', `${TAGS}/${theirs.id}`, { name: theirs.name, type: theirs.type, color: '#000000', icon: 'circle' }, cookie)).status).toBe(404);
  });
});

describe('removing a tag', () => {
  it('retires a gym tag: pickers drop it, climbs that have it still show its name, the name is free again', async () => {
    const added = ((await (await f.call('POST', TAGS, league, cookie)).json()) as SetterTag[]).find((t) => t.name === 'League Boulder')!;
    const res = await f.call('DELETE', `${TAGS}/${added.id}`, undefined, cookie);
    expect(res.status).toBe(200);
    expect((await list()).find((t) => t.id === added.id)).toMatchObject({ retired: true, name: 'League Boulder' });
    expect((await f.call('POST', TAGS, league, cookie)).status).toBe(200);
    expect((await f.call('PUT', `${TAGS}/${added.id}`, league, cookie)).status).toBe(404);
  });

  it('never removes a built-in', async () => {
    const crimp = (await list()).find((t) => t.key === 'holds-crimp')!;
    const res = await f.call('DELETE', `${TAGS}/${crimp.id}`, undefined, cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'builtin' });
  });
});

describe('migration 0056', () => {
  it('seeds the same built-in rows the worker would', async () => {
    const viaWorker = f.db.prepare('select id, gym_id, key, name, type, color, icon, builtin, sort, created_at from setter_tags order by id').all();
    expect(viaWorker).toEqual([]);
    const sql = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../migrations/0056_setter_tags.sql'), 'utf8');
    f.db.exec(sql.split('--> statement-breakpoint').at(-1)!);
    const viaMigration = f.db.prepare('select id, gym_id, key, name, type, color, icon, builtin, sort, created_at from setter_tags order by id').all();
    f.db.exec('delete from setter_tags');
    await list();
    expect(f.db.prepare('select id, gym_id, key, name, type, color, icon, builtin, sort, created_at from setter_tags order by id').all()).toEqual(viaMigration);
    expect(viaMigration).toHaveLength(18);
  });
});
