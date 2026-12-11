import { QueryClient } from '@tanstack/react-query';
import type { Checklist } from '@vekt/shared';
import { isValidElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChecklistCard } from './Checklist';
import { CHECKLIST_KEY, checklistStaleTime, currentInviteUrl, fetchChecklist, hideAction, inviteAction, inviteUrl } from './checklistApi';
import type { ReactElement, ReactNode } from 'react';
import { useShare } from './ShareNote';

const shareSession = vi.hoisted(() => vi.fn());
vi.mock('./share', async (orig) => ({ ...(await orig<typeof import('./share')>()), shareSession }));

const none = { notifications: false, follow: false, climb: false, invite: false };
const card = (data: Checklist | null | undefined, over: Partial<Parameters<typeof ChecklistCard>[0]> = {}) =>
  renderToStaticMarkup(<ChecklistCard data={data} busy={false} error="" note={null} onHide={() => {}} onFollow={() => {}} onInvite={() => {}} go={() => {}} {...over} />);

describe('the card', () => {
  it('shows 0 of 4 with four open rows and Hide for a new account', () => {
    const html = card({ show: true, done: none });
    expect(html).toContain('Get set up');
    expect(html).toContain('0 of 4 done');
    for (const l of ['Turn on notifications', 'Follow a friend', 'Log your first climb', 'Invite a friend']) expect(html).toContain(l);
    expect(html).toContain('aria-label="Hide the setup list"');
    expect(html).toContain('>Hide<');
    expect(html).not.toMatch(/NaN|Infinity|%/);
    expect(html).toContain('href="/settings"');
    expect(html).toContain('href="/"');
    expect(html.match(/<button/g)).toHaveLength(3); // Hide, Follow, Invite
    expect(html).not.toContain('<path');
  });

  it('ticks the rows that are done, out of order, and gives them no control', () => {
    const html = card({ show: true, done: { ...none, climb: true, invite: true } });
    expect(html).toContain('2 of 4 done');
    const rows = Object.fromEntries([...html.matchAll(/<li data-step="(\w+)" data-done="(\w+)">(.*?)<\/li>/g)].map((m) => [m[1], { done: m[2], inner: m[3]! }]));
    for (const s of ['climb', 'invite']) {
      expect(rows[s]!.done).toBe('true');
      expect(rows[s]!.inner).toContain('<path');
      expect(rows[s]!.inner).not.toMatch(/<a |<button/);
    }
    for (const s of ['notifications', 'follow']) {
      expect(rows[s]!.done).toBe('false');
      expect(rows[s]!.inner).not.toContain('<path');
      expect(rows[s]!.inner).toMatch(/<a |<button/);
    }
  });

  it('shows 4 of 4 and still Hide when all done', () => {
    const html = card({ show: true, done: { notifications: true, follow: true, climb: true, invite: true } });
    expect(html).toContain('4 of 4 done');
    expect(html).toContain('>Hide<');
  });

  it('renders nothing when hidden, missing or loading', () => {
    expect(card({ show: false, done: none })).toBe('');
    expect(card(null)).toBe('');
    expect(card(undefined)).toBe('');
  });

  it('shows an error line and the invite link note under the Invite row', () => {
    const html = card({ show: true, done: none }, { error: "Couldn't hide it. Try again.", note: { kind: 'failed', url: 'https://x.test/' } });
    expect(html).toContain("Couldn&#x27;t hide it. Try again.");
    expect(html).toMatch(/data-step="invite".*aria-label="Invite link"/);
  });
});

describe('inviteUrl', () => {
  const env = { native: false, origin: 'https://app.test', apiBase: 'https://vektclimb.com' };
  it('uses the origin in a browser and the site in the apps', () => {
    expect(inviteUrl('u 1', true, env)).toBe('https://app.test/climber/u%201');
    expect(inviteUrl('u1', false, env)).toBe('https://app.test/');
    expect(inviteUrl('u1', true, { ...env, native: true })).toBe('https://vektclimb.com/climber/u1');
  });
});

describe('fetchChecklist', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('is null on 404, throws on 500, parses a good answer', async () => {
    const reply = (status: number, body: unknown = {}) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
    reply(404);
    expect(await fetchChecklist()).toBeNull();
    reply(500);
    await expect(fetchChecklist()).rejects.toThrow();
    reply(200, { show: true, done: none });
    expect(await fetchChecklist()).toEqual({ show: true, done: none });
  });
});

describe('Hide', () => {
  const seeded = () => {
    const qc = new QueryClient();
    qc.setQueryData(CHECKLIST_KEY, { show: true, done: none });
    return qc;
  };
  it('removes the card at once and keeps it removed when the server agrees', async () => {
    const qc = seeded();
    let during: unknown;
    const hide = vi.fn(async () => {
      during = qc.getQueryData(CHECKLIST_KEY);
    });
    expect(await hideAction(qc, hide)).toBe('');
    expect(during).toMatchObject({ show: false });
    expect(qc.getQueryData(CHECKLIST_KEY)).toMatchObject({ show: false });
  });
  it('puts the card back and says so on a 500', async () => {
    const qc = seeded();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));
    expect(await hideAction(qc)).toBe("Couldn't hide it. Try again.");
    expect(qc.getQueryData(CHECKLIST_KEY)).toEqual({ show: true, done: none });
    vi.unstubAllGlobals();
  });
});

describe('Invite', () => {
  beforeEach(() => shareSession.mockReset());
  it.each(['shared', 'copied'] as const)('records the invite after %s and refetches', async (r) => {
    const qc = new QueryClient();
    const inv = vi.spyOn(qc, 'invalidateQueries');
    const mark = vi.fn(async () => {});
    expect(await inviteAction(qc, async () => r, 'https://x/', mark)).toBe('');
    expect(mark).toHaveBeenCalledTimes(1);
    expect(inv).toHaveBeenCalledWith({ queryKey: CHECKLIST_KEY });
  });
  it.each(['cancelled', 'failed'] as const)('does not tick after %s', async (r) => {
    const qc = new QueryClient();
    const mark = vi.fn(async () => {});
    expect(await inviteAction(qc, async () => r, 'https://x/', mark)).toBe('');
    expect(mark).not.toHaveBeenCalled();
  });
  it("says Couldn't save when recording fails", async () => {
    const qc = new QueryClient();
    expect(await inviteAction(qc, async () => 'copied', 'https://x/', async () => Promise.reject(new Error('x')))).toBe("Couldn't save. Try again.");
  });
  it('useShare().share returns the result of the share', async () => {
    let share!: ReturnType<typeof useShare>['share'];
    const Probe = () => {
      share = useShare().share;
      return null;
    };
    renderToStaticMarkup(<Probe />);
    for (const r of ['shared', 'copied', 'cancelled', 'failed'] as const) {
      shareSession.mockResolvedValueOnce(r);
      expect(await share('t', 'u')).toBe(r);
    }
    expect(shareSession).toHaveBeenCalledWith({ title: 't', url: 'u' });
  });
});

// No DOM here: call the card (it has no hooks) and press the elements in the tree it returns.
const find = (node: ReactNode, pick: (e: ReactElement<Record<string, unknown>>) => boolean, out: ReactElement<Record<string, unknown>>[] = []) => {
  if (Array.isArray(node)) node.forEach((n) => find(n, pick, out));
  else if (isValidElement<Record<string, unknown>>(node)) {
    if (pick(node)) out.push(node);
    find(node.props.children as ReactNode, pick, out);
  }
  return out;
};
const pressed = (tree: ReactNode, label: string): ReactElement<Record<string, unknown>> => {
  const hit = find(tree, (e) => (e.type === 'button' || e.type === 'a') && JSON.stringify(e.props.children).includes(label));
  expect(hit).toHaveLength(1);
  return hit[0]!;
};

describe('pressing the rows', () => {
  const props = () => ({ data: { show: true, done: none }, busy: false, error: '', note: null, onHide: vi.fn(), onFollow: vi.fn(), onInvite: vi.fn(), go: vi.fn() });
  it('Follow, Invite and Hide fire their handlers; the links go through go()', () => {
    const p = props();
    const tree = ChecklistCard(p);
    (pressed(tree, 'Follow a friend').props.onClick as () => void)();
    (pressed(tree, 'Invite a friend').props.onClick as () => void)();
    (pressed(tree, 'Hide').props.onClick as () => void)();
    expect([p.onFollow, p.onInvite, p.onHide].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
    const preventDefault = vi.fn();
    (pressed(tree, 'Turn on notifications').props.onClick as (e: unknown) => void)({ preventDefault });
    (pressed(tree, 'Log your first climb').props.onClick as (e: unknown) => void)({ preventDefault });
    expect(p.go.mock.calls).toEqual([['/settings'], ['/']]);
    expect(preventDefault).toHaveBeenCalledTimes(2);
  });
  it('gives every row a spoken state', () => {
    const html = card({ show: true, done: { ...none, follow: true } });
    expect(html.match(/Not done: /g)).toHaveLength(3);
    expect(html.match(/Done: /g)).toHaveLength(1);
  });
});

describe('the invite link on this device', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('is the page origin plus the climber page, or the front page for a hidden name', () => {
    vi.stubGlobal('location', { origin: 'https://app.test' });
    expect(currentInviteUrl('u1', true)).toBe('https://app.test/climber/u1');
    expect(currentInviteUrl('u1', false)).toBe('https://app.test/');
  });
});

describe('keeping a "no list" answer', () => {
  it('never goes stale once the answer is no list, always does while it shows', () => {
    expect(checklistStaleTime({ show: false, done: none })).toBe(Infinity);
    expect(checklistStaleTime(null)).toBe(Infinity);
    expect(checklistStaleTime({ show: true, done: none })).toBe(0);
    expect(checklistStaleTime(undefined)).toBe(0);
  });
  it('refetches after a successful Hide', async () => {
    const qc = new QueryClient();
    qc.setQueryData(CHECKLIST_KEY, { show: true, done: none });
    const inv = vi.spyOn(qc, 'invalidateQueries');
    await hideAction(qc, async () => {});
    expect(inv).toHaveBeenCalledWith({ queryKey: CHECKLIST_KEY });
  });
});
