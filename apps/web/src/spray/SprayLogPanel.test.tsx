import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SprayProblem } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CID, logOf, socialOf } from './socialFixtures';

const noop = async () => ({});
vi.mock('./useSocial', () => ({
  useLogActions: () => ({ log: noop, edit: noop, undo: noop, removeQueued: noop }),
  useLike: () => ({ set: noop, busy: false }),
  useVote: () => ({ vote: noop, busy: false }),
}));

const { SendBar, LogSheetBody, GradeSheetBody, LikeButton, TickLine, VoteStep } = await import('./SprayLogPanel');

const problem = (over: Partial<SprayProblem> = {}) => ({ id: 'p1', grade: 3, publishedAt: Date.UTC(2026, 10, 20, 18), own: false, hidden: false, status: 'published', ...over }) as SprayProblem;
const html = (el: React.ReactElement) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{el}</QueryClientProvider>);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const queuedSend = { userId: 'u1', problemId: 'p1', body: { clientId: CID, result: 'send' as const }, at: 1 };

const bar = (social = socialOf(), over: Partial<SprayProblem> = {}, pending: Parameters<typeof SendBar>[0]['pending'] = []) =>
  html(<SendBar problem={problem(over)} social={social} pending={pending} />);
const sheet = (social = socialOf(), pending: Parameters<typeof SendBar>[0]['pending'] = []) =>
  html(<LogSheetBody problem={problem()} social={social} pending={pending} done={null} onDone={() => {}} onClose={() => {}} />);

describe('SendBar', () => {
  it('is the grade with its sheet, the sends and the tick', () => {
    const h = bar();
    expect(h).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*aria-label="Grade V3, votes and history"/);
    expect(text(h)).toContain('12 sends · 4 likes');
    expect(h).toMatch(/<button[^>]*data-tick[^>]*aria-label="Log this climb"/);
    expect(h).not.toContain('data-tick-done');
    expect(h).not.toContain('Log this problem');
  });
  it('shows done once sent, flashed or waiting on the phone', () => {
    expect(bar(socialOf({ sent: true, logs: [logOf()] }))).toMatch(/data-tick-done="true"[^>]*aria-label="Sent\. Log again"/);
    expect(bar(socialOf({ sent: true, flashed: true }))).toContain('aria-label="Flashed. Log again"');
    expect(bar(socialOf(), {}, [queuedSend])).toContain('data-tick-done');
  });
  it('a draft has the grade only', () => {
    const h = bar(socialOf(), { status: 'draft' });
    expect(text(h)).toContain('V3');
    expect(h).not.toContain('data-tick');
    expect(h).not.toContain('aria-haspopup');
    expect(text(h)).not.toContain('sends');
  });
  it('a hidden problem has the grade and the hidden line', () => {
    const h = bar(socialOf(), { hidden: true });
    expect(text(h)).toContain('The gym hid this problem. Nobody can log or comment on it.');
    expect(h).not.toContain('data-tick');
    expect(text(h)).not.toContain('sends');
  });
});

describe('LogSheetBody', () => {
  it('has When and Sent it, Flash and Attempt', () => {
    const h = sheet();
    expect(h).toContain('role="group" aria-label="Log this problem"');
    for (const w of ['Sent it', 'Flash', 'Attempt']) expect(text(h)).toContain(w);
    expect(h).toContain('aria-label="When"');
    expect(h).toContain('min="2026-11-20"');
    expect(h).not.toContain('data-sent-line');
  });
  it('with a send of yours: the Sent line and day, and no Flash', () => {
    const h = sheet(socialOf({ sent: true, logs: [logOf()] }));
    expect(text(h)).toContain('Sent on Wed 9 Dec');
    expect(h).toContain('data-sent-line');
    expect(text(h)).not.toContain('Flash');
    expect(text(h)).toContain('Attempt');
  });
  it('a flash reads Flashed', () => {
    expect(text(sheet(socialOf({ sent: true, flashed: true, logs: [logOf({ result: 'flash', tries: 1 })] })))).toContain('Flashed');
  });
  it('an attempt alone gives no Sent line and no Flash', () => {
    const h = sheet(socialOf({ logs: [logOf({ result: 'attempt', tries: 2 })] }));
    expect(h).not.toContain('data-sent-line');
    expect(text(h)).not.toContain('Flash');
  });
  it('a queued send shows Sent and the saved-on-phone line, and no Flash', () => {
    const h = sheet(socialOf(), [queuedSend]);
    expect(h).toContain('data-sent-line');
    expect(text(h)).toContain("Saved on this phone. It sends when you're back online.");
    expect(text(h)).not.toContain('Flash');
  });
  it('every button has the 44 px height and the focus ring', () => {
    // The When chips are the shared picker's own (`vekt-chip`, 44 px in the stylesheet).
    const buttons = [...(sheet() + bar() + html(<LikeButton problemId="p1" social={socialOf()} onError={() => {}} />)).matchAll(/<button\b[^>]*>/g)].map((m) => m[0]).filter((b) => !b.includes('data-log-when'));
    expect(buttons.length).toBeGreaterThanOrEqual(6);
    for (const b of buttons) {
      expect(b, b).toMatch(/min-h-1[12]/);
      expect(b, b).toContain('focus-visible:outline-2');
    }
  });
});

describe('LikeButton', () => {
  it('reads Like, and Liked pressed', () => {
    const h = html(<LikeButton problemId="p1" social={socialOf()} onError={() => {}} />);
    expect(h).toMatch(/aria-pressed="false"[^>]*>[\s\S]*?Like</);
    const on = html(<LikeButton problemId="p1" social={socialOf({ liked: true })} onError={() => {}} />);
    expect(text(on)).toContain('Liked');
    expect(on).toContain('aria-pressed="true"');
  });
});

describe('GradeSheetBody: the grade, the crowd and the vote', () => {
  const sheetOf = (you = {}, rest = {}) => html(<GradeSheetBody problem={problem()} social={socialOf({ sent: true, logs: [logOf()], ...you }, rest)} />);
  it('has the set grade, what climbers say and the history', () => {
    const t = text(sheetOf({}, { crowd: { grade: 5, votes: 7, spread: null } }));
    expect(t).toContain('Set as V3');
    expect(t).toContain('Climbers say V5 · 7 votes');
    expect(t).toContain('Grade history');
  });
  it('offers Vote to a climber who can vote and has not', () => {
    const t = text(sheetOf({ canVote: true }));
    expect(t).toContain('Vote');
    expect(t).not.toContain('Change vote');
    expect(t).not.toContain('Remove my vote');
  });
  it('offers Change vote and Remove my vote once voted', () => {
    const t = text(sheetOf({ canVote: true, vote: 5 }));
    expect(t).toContain('Change vote');
    expect(t).toContain('Remove my vote');
  });
  it('offers nothing when the climber cannot vote', () => {
    expect(sheetOf({ canVote: false })).not.toContain('<button');
  });
});

describe('TickLine', () => {
  it('has the check and the word, fading in only where motion is welcome', () => {
    const h = html(<TickLine result="send" />);
    expect(text(h)).toContain('Sent');
    expect(h).toContain('motion-safe:');
    expect(h).toContain('<svg');
    expect(text(html(<TickLine result="flash" />))).toContain('Flashed');
  });
});

describe('VoteStep', () => {
  it('asks, with 18 grade radios and Skip', () => {
    const h = html(<VoteStep value={null} onVote={() => {}} onSkip={() => {}} />);
    expect(h).toContain('role="radiogroup" aria-label="How hard did it feel?"');
    expect(text(h)).toContain('How hard did it feel?');
    expect(h.match(/role="radio"/g)).toHaveLength(18);
    expect(text(h)).toContain('V0');
    expect(text(h)).toContain('V17');
    expect(text(h)).toContain('Skip');
    expect(h.match(/tabindex="0"/g)).toHaveLength(1); // one tab stop
  });
  it('checks the chosen grade and makes it the tab stop', () => {
    const h = html(<VoteStep value={5} onVote={() => {}} onSkip={() => {}} />);
    expect(h.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(h).toMatch(/aria-checked="true"[^>]*tabindex="0"|tabindex="0"[^>]*aria-checked="true"/);
  });
});
