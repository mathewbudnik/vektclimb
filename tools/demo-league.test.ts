import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildDemoLeagueSql } from './demo-league-sql';

describe('demo league seed', () => {
  const sql = buildDemoLeagueSql({ me: "Mat O'Neil", now: Date.UTC(2026, 10, 25, 18), timeZone: 'America/Chicago' });
  it('has 40 demo players, all marked is_demo', () => {
    const players = sql.match(/INSERT OR IGNORE INTO players \(id, display_name, birth_year, is_demo\) VALUES \('demo-[^)]*\)/g) ?? [];
    expect(players).toHaveLength(40);
    expect(players.every((p) => p.endsWith(', 1)'))).toBe(true);
  });
  it('quotes the real player name and seeds last week open, so the app closes it', () => {
    expect(sql).toContain("display_name = 'Mat O''Neil'");
    expect(sql).not.toMatch(/INSERT[^;]*league_members[^;]*'(up|stay|down)'/);
  });
  it('refuses --remote', () => {
    expect(() => execFileSync('npx', ['tsx', fileURLToPath(new URL('./demo-league.ts', import.meta.url)), '--me', 'Mat', '--remote'], { stdio: 'pipe' })).toThrow();
  });
});

describe('demo crew and held walls', () => {
  const sql = buildDemoLeagueSql({ me: 'Mat', now: Date.UTC(2026, 10, 25, 18), timeZone: 'America/Chicago' });
  it('puts the real player in a demo crew with two demo climbers', () => {
    expect(sql).toContain("INSERT OR IGNORE INTO crews (id, gym_id, name, invite_code, created_by, created_at) SELECT 'demo-crew'");
    expect(sql.match(/INSERT OR IGNORE INTO crew_members/g)).toHaveLength(3);
  });
  it('sends on two walls so the player holds them', () => {
    expect(sql.match(/'demo-h-me-[01]-\d+'/g)?.length).toBe(16 * 2); // 8 sends × 2 walls, id and client_id
  });
});
