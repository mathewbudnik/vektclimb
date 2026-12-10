import type { PlayerSession } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SessionCard } from './SessionsSection';

const climb = (over: Partial<PlayerSession['climbs'][number]> = {}): PlayerSession['climbs'][number] => ({
  ascentId: 'a1', at: 1, grade: 'V3', hold: 'Blue', wall: 'Arch 2', flash: false, scored: true, reason: null, ...over,
});
const session = (climbs: PlayerSession['climbs'], scored: number): PlayerSession => ({
  gym: 'sst', day: '2026-12-01', start: 1, end: 2, sends: climbs.length, flashes: 0, scored, xp: 0, walls: ['Arch 2'], climbs,
});
const html = (s: PlayerSession) => renderToStaticMarkup(<SessionCard s={s} userId={null} isPrivate={null} />);

describe('SessionCard unscored count', () => {
  it('counts a send that missed for a real reason', () => {
    expect(html(session([climb({ scored: false, reason: 'outside_hours' })], 0))).toContain('1 not scored');
  });

  it('does not count game_off sends: the game is off, so nothing was missed', () => {
    const out = html(session([climb({ scored: false, reason: 'game_off' }), climb({ ascentId: 'a2', scored: false, reason: 'game_off' })], 0));
    expect(out).not.toContain('not scored');
  });

  it('counts only the real misses when both kinds are in one day', () => {
    const out = html(session([climb({ scored: false, reason: 'game_off' }), climb({ ascentId: 'a2', scored: false, reason: 'stale' })], 0));
    expect(out).toContain('1 not scored');
  });
});

describe('SessionCard with a spray send (S5)', () => {
  it('lists the spray wall, counts the send and does not call it not scored', () => {
    const out = html({ ...session([climb({ ascentId: 'spray:l1', grade: 'V5', hold: '', wall: 'Spray wall · Steep', spray: { problemId: 'p1', problemAvailable: true } })], 1), walls: ['Spray wall · Steep'] });
    expect(out).toContain('Spray wall · Steep');
    expect(out).toContain('1 send');
    expect(out).not.toContain('not scored');
    expect(out).not.toContain('XP');
  });
});
