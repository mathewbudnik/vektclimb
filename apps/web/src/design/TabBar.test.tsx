import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { REMIX, REMIX_FILL } from './remixIcons';

// Crews, divisions and the feed are paused in a normal build (parked.ts); these tests are about them being on.
vi.stubEnv('VITE_EXTRAS_DEFAULT', '1');

let mockPath = '/stack';
let mockSearch: Record<string, unknown> = {};
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...rest }: { to: string; children: unknown; [k: string]: unknown }) => (
    <a href={to} {...(rest as object)}>{children as never}</a>
  ),
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: mockPath, search: mockSearch } }),
  useNavigate: () => vi.fn(),
}));

let mockGameOn = true;
vi.mock('../gym/useGameOn', () => ({ useGameOn: () => mockGameOn }));

const { TabBar } = await import('./TabBar');

const html = () => renderToStaticMarkup(<TabBar />);
const items = () => html().split('<li>').slice(1) as [string, string, string, string, string];
const texts = () => html().split('<li>').slice(1).map((li) => li.replace(/<[^>]+>/g, ''));
const text = (li: string) => li.replace(/<[^>]+>/g, '');
const pathOf = (li: string) => /<path d="([^"]+)"/.exec(li)![1];

describe('TabBar', () => {
  it('paused (the normal build): no Feed tab, four columns', () => {
    vi.stubEnv('VITE_EXTRAS_DEFAULT', '0');
    try {
      expect(texts()).toEqual(['Map', 'Gym', 'Log', 'You']);
      expect(html()).toContain('grid-cols-4');
    } finally {
      vi.stubEnv('VITE_EXTRAS_DEFAULT', '1');
    }
  });

  it('has five tabs in order, Log is a plain outline tab', () => {
    const lis = items();
    expect(lis.map(text)).toEqual(['Map', 'Gym', 'Log', 'Feed', 'You']);
    expect(lis[2]).toContain('<button');
    expect(lis[2]).toContain('data-log-anywhere');
    expect(lis[2]).toContain('aria-label="Log a climb"');
    expect(pathOf(lis[2])).toBe(REMIX.log);
    expect(html()).toContain('grid-cols-5');
    expect(html()).not.toContain('vekt-cta');
  });

  it('keeps five tabs with the game on or off: Divisions opens from You', () => {
    for (const on of [true, false]) {
      mockGameOn = on;
      expect(texts()).toEqual(['Map', 'Gym', 'Log', 'Feed', 'You']);
    }
    mockGameOn = true;
  });

  it('fills only the active tab', () => {
    mockPath = '/gym/sst';
    try {
      const lis = items();
      expect(pathOf(lis[1])).toBe(REMIX_FILL.gym);
      expect(lis[1]).toContain('aria-current="page"');
      expect(pathOf(lis[0])).toBe(REMIX.map);
      expect(pathOf(lis[3])).toBe(REMIX.home);
      expect(pathOf(lis[4])).toBe(REMIX.you);
      expect(html().match(/aria-current/g)).toHaveLength(1);
    } finally {
      mockPath = '/stack';
    }
  });

  it('keeps Feed lit on a session page, Gym on a spray wall, You on Divisions', () => {
    const lit = (path: string) => {
      mockPath = path;
      return items().findIndex((li) => li.includes('aria-current="page"'));
    };
    try {
      expect(lit('/session/u-lena%3Asst%3A2026-12-01')).toBe(3);
      expect(lit('/spray/w1')).toBe(1);
      expect(lit('/stack')).toBe(4);
    } finally {
      mockPath = '/stack';
    }
  });

  it('lights Log, not Map, on the Log screen', () => {
    mockPath = '/';
    mockSearch = { log: true };
    try {
      const lis = items();
      expect(lis[2]).toContain('aria-current="page"');
      expect(pathOf(lis[2])).toBe(REMIX_FILL.log);
      expect(lis[0]).not.toContain('aria-current');
      expect(pathOf(lis[0])).toBe(REMIX.map);
      expect(html().match(/aria-current/g)).toHaveLength(1);
    } finally {
      mockPath = '/stack';
      mockSearch = {};
    }
  });
});
