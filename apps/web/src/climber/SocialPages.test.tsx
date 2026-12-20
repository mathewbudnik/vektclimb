import type { ClimberSend } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { FollowLine, SendersPage, SendsUpNow, when } from './SocialPages';

let senders: unknown;
vi.mock('./social', () => ({ useSenders: () => senders, useFollowList: () => ({ isPending: true }) }));

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const render = (el: React.ReactElement) => text(renderToStaticMarkup(el));
const noop = () => {};
const NOON = Date.UTC(2026, 11, 18, 18); // Friday noon in Houston

describe('when', () => {
  it('names the day by gym time, then the date', () => {
    const ago = (days: number) => when(NOON - days * 864e5, NOON);
    expect([ago(0), ago(1), ago(3), ago(8)]).toEqual(['Today', 'Yesterday', 'Tuesday', 'Dec 10']);
    expect(when(Date.UTC(2026, 11, 18, 5), NOON)).toBe('Yesterday'); // 11 PM the night before in Houston
  });
});

describe('who sent it', () => {
  const page = (people: unknown[], unnamed: number) => {
    senders = { data: { people, unnamed } };
    return render(<SendersPage climbId="c1" onPerson={noop} />);
  };
  it('lists names, you as You, and counts the rest without naming them', () => {
    const out = page([{ userId: 'me', name: 'Mat', own: true, at: Date.now(), flash: true }, { userId: 'a', name: 'Ann', own: false, at: Date.now(), flash: false }], 2);
    expect(out).toContain('You Flashed · Today');
    expect(out).toContain('Ann Sent · Today');
    expect(out).toContain('2 more sent it. Their names aren’t shown.');
  });
  it('says so when nobody has, and when nobody can be named', () => {
    expect(page([], 0)).toBe('Nobody has sent it yet.');
    expect(page([], 1)).toBe('1 sent it. Their names aren’t shown.');
  });
});

describe('a climber’s page', () => {
  const up = Array.from({ length: 5 }, (_, i): ClimberSend => ({ climbId: `c${i}`, gym: 'sst', wall: `Wall ${i}`, grade: 'V4', holdColor: '#376bfb', at: Date.now(), flash: false, youSent: i === 0 }));
  const sends = (all: boolean, list = up) => render(<SendsUpNow up={list} all={all} onShowAll={noop} onClimb={noop} />);
  it('shows three sends, then all in place, and marks the one you sent', () => {
    expect(sends(false)).toContain('Wall 0 Sent · Today · You sent it too');
    expect(sends(false)).not.toContain('Wall 3');
    expect(sends(false)).toContain('Show all 5 sends');
    expect(sends(true)).toContain('Wall 4');
    expect(sends(true)).not.toContain('Show all');
    expect(sends(false, [])).toBe('');
  });
  it('counts followers in the singular and plural', () => {
    expect(render(<FollowLine follows={{ followers: 1, following: 4 }} onPeople={noop} />)).toBe('1 follower 4 following');
  });
});
