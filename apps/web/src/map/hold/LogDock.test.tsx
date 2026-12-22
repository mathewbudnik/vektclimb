import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { holdLook } from '../holdLook';
import type { Bar, MapLogClimb } from './useMapLog';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...rest }: { children?: unknown; to: string }) => <a href={to} {...rest}>{children as never}</a>,
  useNavigate: () => () => {},
  useRouterState: () => false,
}));
vi.mock('../../session', () => ({ useMe: () => ({ data: { displayName: 'Moss Back' } }) }));
const { LogDock, dockWords, pull, putsAway } = await import('./LogDock');

const climb: MapLogClimb = { id: 'c1', wallId: 'w1', wallName: 'Hummingbird', grade: 'V4', hold: '#E02424' };
const send = (over: Partial<Extract<Bar, { kind: 'send' }>> = {}): Bar => ({ kind: 'send', climb, flash: false, phase: 'held', xp: null, line: null, notice: null, ...over });
const trying: Bar = { kind: 'try', climb, tries: 2 };
const note: Bar = { kind: 'note', climb: null, text: 'Sign in to log climbs', link: { to: '/onboarding', label: 'Sign in' } };
const off = () => {};
const render = (bar: Bar | null) => renderToStaticMarkup(<LogDock bar={bar} calm rows={[]} layer={null} onUndo={off} onDetails={off} onDismiss={off} onUp={off} onSize={off} />);

describe('what the dock says', () => {
  it('a send and a flash offer the details while they wait', () => {
    expect(dockWords(send())).toEqual({ title: 'Sent V4', sub: 'Add details', details: true, failed: false });
    expect(dockWords(send({ flash: true, phase: 'posting' })).title).toBe('Flashed V4');
  });

  it('once saved it gives the points and the line, or the details again when there are none', () => {
    expect(dockWords(send({ phase: 'saved', xp: 25, line: 'You hold Hummingbird · Sam needs 2 sends' }))).toMatchObject({ title: 'Sent V4 · +25 XP', sub: 'You hold Hummingbird' });
    expect(dockWords(send({ phase: 'saved', xp: 25 }))).toMatchObject({ title: 'Sent V4 · +25 XP', sub: 'Add details' });
    expect(dockWords(send({ phase: 'saved' })).sub).toBe('Add details');
    // The map stays clear: a reason the send took no territory is one short line, not its full sentence (D27).
    const unverified = 'Unverified location. Saved, but no territory: your phone didn’t confirm you’re at the gym. To take territory, allow location.';
    expect(dockWords(send({ phase: 'saved', xp: 10, notice: unverified, short: 'No territory · location not confirmed' }))).toMatchObject({ title: 'Sent V4 · +10 XP', sub: 'No territory · location not confirmed' });
    expect(dockWords(send({ phase: 'saved', line: 'You hold Hummingbird · Sam needs 2 sends', notice: 'Held for a day.', short: 'Territory in 24 h' })).sub).toBe('You hold Hummingbird · Territory in 24 h');
    expect(dockWords(send({ phase: 'saved', notice: 'That day isn’t open' })).sub).toBe('That day isn’t open');
  });

  it('a waiting send says it is not synced yet; a failed one says what to do once', () => {
    expect(dockWords(send({ phase: 'queued', line: 'Saved on this phone. It syncs when you are back online.' })).sub).toBe('On this phone, not synced yet');
    expect(dockWords(send({ phase: 'failed', notice: 'Not saved. Try again.' }))).toEqual({ title: 'Not saved', sub: 'Log it again.', details: false, failed: true });
    expect(dockWords(send({ phase: 'failed', notice: 'Not saved. This browser keeps nothing offline.' })).sub).toBe('This browser keeps nothing offline.');
    expect(dockWords(send({ phase: 'failed', notice: 'New set. These sends were not saved.' })).sub).toBe('New set. These sends were not saved.');
  });

  it('a try names the wall, a note only its text', () => {
    expect(dockWords(trying)).toEqual({ title: 'Try 2 on V4', sub: 'Hummingbird', details: false, failed: false });
    expect(dockWords(note)).toMatchObject({ title: 'Sign in to log climbs', sub: null });
  });
});

describe('its two sides', () => {
  it('renders nothing with nothing to say', () => expect(render(null)).toBe(''));

  it('the right side is Undo while that still works, then You', () => {
    expect(render(send())).toContain('data-log-undo');
    expect(render(trying)).toContain('data-log-undo');
    for (const phase of ['posting', 'saved', 'queued', 'failed'] as const) {
      expect(render(send({ phase }))).not.toContain('data-log-undo');
      expect(render(send({ phase }))).toContain('data-log-you');
    }
  });

  it('the left side opens the details of a send that was not refused, never of a try or a note', () => {
    for (const phase of ['held', 'posting', 'saved', 'queued'] as const) expect(render(send({ phase }))).toContain('data-log-details');
    for (const bar of [send({ phase: 'failed' }), trying, note]) expect(render(bar)).not.toContain('data-log-details');
  });

  it('a note’s link takes the right side', () => {
    expect(render(note)).toContain('href="/onboarding"');
    expect(render(note)).not.toContain('data-log-you');
  });

  it('the dot is the climb’s own colour, as its mark is on the map; a failed send’s is not', () => {
    for (const hold of ['#fc28fc', '#389867', '#000000', '#fffd38']) {
      const { background, color } = holdLook(hold);
      const of = { climb: { ...climb, hold } };
      for (const bar of [send(of), send({ ...of, flash: true, phase: 'saved' }), { ...trying, ...of } as Bar]) expect(render(bar)).toContain(`background:${background};color:${color}`);
      expect(render(send({ ...of, phase: 'failed', notice: 'Not saved. Try again.' }))).not.toContain(background);
    }
  });

  it('a failed send warns: red, with the warning icon', () => {
    const html = render(send({ phase: 'failed', notice: 'Not saved. Try again.' }));
    expect(html).toContain('bg-[var(--red)]');
    expect(html).toContain('M11 15H13V17H11V15Z');
  });

  it('announces the words and not the buttons', () => {
    const html = render(send());
    const at = html.indexOf('role="status"');
    const status = html.slice(at, html.indexOf('</div>', at));
    expect(status).toContain('Sent V4');
    expect(status).not.toContain('<button');
  });
});

describe('putting it away', () => {
  it('a flick or a long drag down does; a nudge, a slow short drag and anything upward do not', () => {
    expect(putsAway(30, 0.9)).toBe(true);
    expect(putsAway(60, 0)).toBe(true);
    expect(putsAway(18, 0.1)).toBe(false);
    expect(putsAway(0, 0)).toBe(false);
    expect(putsAway(60, -0.5)).toBe(false);
  });

  it('follows the finger down and resists going up', () => {
    expect(pull(40)).toBe(40);
    expect(pull(-200)).toBeGreaterThan(-12.1);
  });
});
