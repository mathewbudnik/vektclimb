import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Bar, MapLogClimb } from './useMapLog';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: unknown; to: string }) => <a href={to}>{children as never}</a>,
}));
const { LogBar } = await import('./LogBar');

const climb: MapLogClimb = { id: 'c1', wallId: 'w1', wallName: 'Hummingbird', grade: 'V4', hold: '#E02424' };
const send = (over: Partial<Extract<Bar, { kind: 'send' }>> = {}): Bar => ({ kind: 'send', climb, flash: false, phase: 'held', xp: null, line: null, notice: null, ...over });
const render = (bar: Bar | null) => renderToStaticMarkup(<LogBar bar={bar} onUndo={() => {}} onDetails={() => {}} />);
const title = (html: string) => html.match(/data-log-bar-title[^>]*>([^<]*)</)?.[1];
const sub = (html: string) => html.match(/data-log-bar-sub[^>]*>([^<]*)</)?.[1];

describe('LogBar', () => {
  it('renders nothing without a bar', () => {
    expect(render(null)).toBe('');
  });

  it('titles a flash, a send and a try', () => {
    expect(title(render(send({ flash: true })))).toBe('Flashed V4');
    expect(title(render(send()))).toBe('Sent V4');
    expect(title(render({ kind: 'try', climb, tries: 3 }))).toBe('Try 3 on V4');
    expect(title(render({ kind: 'note', climb: null, text: 'Already sent. A try only counts before the send.' }))).toBe('Already sent. A try only counts before the send.');
  });

  it('is a status with its kind and phase, in the glass classes', () => {
    const html = render(send({ phase: 'posting' }));
    expect(html).toMatch(/<div role="status"[^>]*>\s*<b data-log-bar-title/);
    expect(html).toContain('data-log-bar="send"');
    expect(html).toContain('data-log-phase="posting"');
    expect(html).toContain('vekt-petals vekt-petal-glass');
    expect(render({ kind: 'try', climb, tries: 1 })).toContain('data-log-bar="try"');
    expect(render({ kind: 'try', climb, tries: 1 })).not.toContain('data-log-phase');
  });

  it('announces only the text: role="status" wraps the title and sub, not the buttons', () => {
    const html = render(send());
    expect(html.match(/role="status"/g)).toHaveLength(1);
    const status = html.slice(html.indexOf('role="status"'), html.indexOf('</div>', html.indexOf('role="status"')));
    expect(status).toContain('data-log-bar-title');
    expect(status).toContain('data-log-bar-sub');
    expect(status).not.toContain('<button');
    expect(html).toContain('data-log-undo');
    expect(html).toContain('data-log-details');
  });

  it('offers Undo only while a send is held, and for a try', () => {
    expect(render(send({ phase: 'held' }))).toContain('data-log-undo');
    for (const phase of ['posting', 'saved', 'queued', 'failed'] as const) expect(render(send({ phase }))).not.toContain('data-log-undo');
    expect(render({ kind: 'try', climb, tries: 1 })).toContain('data-log-undo');
    expect(render({ kind: 'note', climb: null, text: 'x' })).not.toContain('data-log-undo');
  });

  it('offers Add details on a send that is not failed, never on a try or a note', () => {
    for (const phase of ['held', 'posting', 'saved', 'queued'] as const) expect(render(send({ phase }))).toContain('data-log-details');
    expect(render(send({ phase: 'failed' }))).not.toContain('data-log-details');
    expect(render({ kind: 'try', climb, tries: 1 })).not.toContain('data-log-details');
    expect(render({ kind: 'note', climb: null, text: 'x' })).not.toContain('data-log-details');
  });

  it('subs: wall while held, XP and line and notice when saved, the line when queued, the notice when failed', () => {
    expect(sub(render(send()))).toBe('Hummingbird');
    expect(sub(render(send({ phase: 'posting' })))).toBe('Hummingbird');
    expect(sub(render(send({ phase: 'saved', xp: 25, line: 'You hold Hummingbird', notice: 'Unverified location.' })))).toBe('+25 XP · You hold Hummingbird · Unverified location.');
    expect(sub(render(send({ phase: 'saved', xp: 25 })))).toBe('+25 XP');
    expect(sub(render(send({ phase: 'saved' })))).toBe('Hummingbird');
    expect(sub(render(send({ phase: 'queued', line: 'Saved on this phone. It syncs when you are back online.' })))).toBe('Saved on this phone. It syncs when you are back online.');
    const failed = render(send({ phase: 'failed', notice: 'Not saved. Try again.' }));
    expect(title(failed)).toBe('Not saved');
    expect(sub(failed)).toBe('Not saved. Try again.');
  });

  it('map-first: it sits at the dock’s foot, and Undo and Add details are quiet glass pills, not purple text', () => {
    const html = renderToStaticMarkup(<LogBar bar={send()} onUndo={() => {}} onDetails={() => {}} mapFirst />);
    expect(html).toContain('bottom:max(20px, env(safe-area-inset-bottom))');
    expect(html).toMatch(/<button[^>]*data-log-undo[^>]*class="vekt-glass /);
    expect(html).toMatch(/<button[^>]*data-log-details[^>]*class="vekt-glass /);
    expect(html).not.toContain('text-yours');
    expect(render(send())).toContain('bottom:calc(16px + env(safe-area-inset-bottom))');
  });

  it('map-first: a failed send warns and says what to do once; a waiting one says it is not synced yet', () => {
    const glass = (bar: Bar) => renderToStaticMarkup(<LogBar bar={bar} onUndo={() => {}} onDetails={() => {}} mapFirst />);
    const failed = glass(send({ phase: 'failed', notice: 'Not saved. Try again.' }));
    expect(title(failed)).toBe('Not saved');
    expect(sub(failed)).toBe('Log it again.');
    expect(failed).toContain('bg-[var(--red)]');
    expect(failed).toContain('M11 15H13V17H11V15Z'); // the warning icon, not the check
    expect(sub(glass(send({ phase: 'failed', notice: 'Not saved. This browser keeps nothing offline.' })))).toBe('This browser keeps nothing offline.');
    expect(sub(glass(send({ phase: 'failed', notice: 'New set. These sends were not saved.' })))).toBe('New set. These sends were not saved.');
    expect(sub(glass(send({ phase: 'queued', line: 'Saved on this phone. It syncs when you are back online.' })))).toBe('Saved on this phone. Not synced yet.');
    // Off, as before: the check and the notice as it came.
    const off = render(send({ phase: 'failed', notice: 'Not saved. Try again.' }));
    expect(off).not.toContain('bg-[var(--red)]');
    expect(off).not.toContain('M11 15H13V17H11V15Z');
  });

  it('a note renders its link and no icon', () => {
    const html = render({ kind: 'note', climb: null, text: 'Sign in to log climbs', link: { to: '/onboarding', label: 'Sign in' } });
    expect(html).toContain('href="/onboarding"');
    expect(html).toContain('>Sign in<');
    expect(html).not.toContain('<svg');
    expect(render(send())).toContain('<svg');
  });
});
