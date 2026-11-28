import { beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { d1, migratedDb } from './d1';
import { defaultInk } from '@vekt/shared';
import { HIDDEN_CREW, HIDDEN_NAME, crewViewNames, isHeld, publicCrewNames, publicNames, publicPlayers } from '../src/names';

let db: DatabaseSync;
beforeEach(() => {
  db = migratedDb();
  db.exec(`insert into players (id, display_name, created_at) values
    ('ok', 'Okay', 1), ('priv', 'Private', 1), ('gone', 'Gone', 1), ('held', 'Held', 1)`);
  db.exec(`update players set show_name = 0 where id = 'priv'`);
  db.exec(`update players set deleted_at = 5 where id = 'gone'`);
  db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('player', 'held', 1)`);
});

describe('publicNames', () => {
  it('hides private, deleted, held and missing players, shows the rest', async () => {
    const m = await publicNames(d1(db), ['ok', 'priv', 'gone', 'held', 'nobody']);
    expect(Object.fromEntries(m)).toEqual({ ok: 'Okay', priv: HIDDEN_NAME, gone: HIDDEN_NAME, held: HIDDEN_NAME, nobody: HIDDEN_NAME });
    expect(HIDDEN_NAME).toBe('A climber');
  });
  it('shows the name again once the hold is resolved', async () => {
    db.exec(`update moderation_holds set resolved_at = 9, resolution = 'cleared' where target_id = 'held'`);
    expect((await publicNames(d1(db), ['held'])).get('held')).toBe('Held');
  });
  it('handles more ids than one chunk', async () => {
    const ids = Array.from({ length: 200 }, (_, i) => `p${i}`);
    for (const id of ids) db.exec(`insert into players (id, display_name, created_at) values ('${id}', 'N${id}', 1)`);
    const m = await publicNames(d1(db), ids);
    expect(m.size).toBe(200);
    expect(m.get('p199')).toBe('Np199');
  });
});

describe('publicPlayers', () => {
  it('publicPlayers gives the picked ink, the default before a pick, and null for a private player', async () => {
    db.exec(`insert into players (id, display_name, created_at, ink) values ('inked', 'Inked', 1, 'pink')`);
    db.exec(`update players set ink = 'green' where id in ('priv', 'gone', 'held')`);
    const m = await publicPlayers(d1(db), ['inked', 'ok', 'priv', 'gone', 'held', 'nobody']);
    expect(Object.fromEntries(m)).toEqual({
      inked: { name: 'Inked', ink: 'pink' },
      ok: { name: 'Okay', ink: defaultInk('ok') },
      priv: { name: HIDDEN_NAME, ink: null },
      gone: { name: HIDDEN_NAME, ink: null },
      held: { name: HIDDEN_NAME, ink: null },
      nobody: { name: HIDDEN_NAME, ink: null },
    });
  });
});

describe('crewViewNames', () => {
  it('shows show_name-off players to crewmates but still hides deleted and held', async () => {
    const m = await crewViewNames(d1(db), ['priv', 'gone', 'held', 'ok']);
    expect(Object.fromEntries(m)).toEqual({ priv: 'Private', gone: HIDDEN_NAME, held: HIDDEN_NAME, ok: 'Okay' });
  });
});

describe('publicCrewNames', () => {
  it('shows A crew while the crew is held', async () => {
    db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values ('g', 'g', 'G', 'UTC', 0, 0, '{}', '{}')`);
    db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('c1', 'g', 'Crushers', 'AAAA', 'ok', 1), ('c2', 'g', 'Slabbers', 'BBBB', 'ok', 1)`);
    db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('crew', 'c2', 1)`);
    const m = await publicCrewNames(d1(db), ['c1', 'c2']);
    expect(m.get('c1')).toBe('Crushers');
    expect(m.get('c2')).toBe(HIDDEN_CREW);
    expect(HIDDEN_CREW).toBe('A crew');
  });
});

describe('isHeld', () => {
  it('is true only for an open hold of that type', async () => {
    expect(await isHeld(d1(db), 'player', 'held')).toBe(true);
    expect(await isHeld(d1(db), 'crew', 'held')).toBe(false);
    expect(await isHeld(d1(db), 'player', 'ok')).toBe(false);
  });
});
