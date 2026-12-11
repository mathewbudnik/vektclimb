import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { REMIX, REMIX_FILL } from './remixIcons';

let mockPath = '/stack';
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...rest }: { to: string; children: unknown; [k: string]: unknown }) => (
    <a href={to} {...(rest as object)}>{children as never}</a>
  ),
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: mockPath } }),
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
  it('has five tabs in order, Log is a plain outline tab', () => {
    const lis = items();
    expect(lis.map(text)).toEqual(['Map', 'Divisions', 'Log', 'Feed', 'You']);
    expect(lis[2]).toContain('<button');
    expect(lis[2]).toContain('data-log-anywhere');
    expect(lis[2]).toContain('aria-label="Log a climb"');
    expect(pathOf(lis[2])).toBe(REMIX.log);
    expect(html()).not.toContain('vekt-cta');
    expect(html()).not.toContain('data-tab-notch');
  });

  it('fills only the active tab', () => {
    const lis = items();
    expect(pathOf(lis[1])).toBe(REMIX_FILL.divisions);
    expect(lis[1]).toContain('aria-current="page"');
    expect(pathOf(lis[0])).toBe(REMIX.map);
    expect(pathOf(lis[3])).toBe(REMIX.home);
    expect(pathOf(lis[4])).toBe(REMIX.you);
    expect(html().match(/aria-current/g)).toHaveLength(1);
  });

  it('keeps Feed lit on a session page', () => {
    mockPath = '/session/u-lena%3Asst%3A2026-12-01';
    try {
      const lis = items();
      expect(lis[3]).toContain('aria-current="page"');
      expect(pathOf(lis[3])).toBe(REMIX_FILL.home);
      expect(html().match(/aria-current/g)).toHaveLength(1);
    } finally {
      mockPath = '/stack';
    }
  });

  it('drops Divisions when the game is off', () => {
    mockGameOn = false;
    try {
      expect(texts()).toEqual(['Map', 'Log', 'Feed', 'You']);
      expect(html()).toContain('grid-cols-4');
    } finally {
      mockGameOn = true;
    }
  });
});
