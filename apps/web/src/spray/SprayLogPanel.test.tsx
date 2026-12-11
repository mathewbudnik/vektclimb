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

const { SprayLogPanel, TickLine, VoteStep } = await import('./SprayLogPanel');

const problem = (over: Partial<SprayProblem> = {}) => ({ id: 'p1', publishedAt: Date.UTC(2026, 10, 20, 18), own: false, hidden: false, status: 'published', ...over }) as SprayProblem;
const html = (el: React.ReactElement) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{el}</QueryClientProvider>);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const queuedSend = { userId: 'u1', problemId: 'p1', body: { clientId: CID, result: 'send' as const }, at: 1 };

describe('SprayLogPanel', () => {
  it('shows the counts, the log group, When, Like and Flash with no log yet', () => {
    const h = html(<SprayLogPanel problem={problem()} social={socialOf()} pending={[]} />);
    expect(text(h)).toContain('12 sends · 4 likes');
    expect(h).toContain('role="group" aria-label="Log this problem"');
    for (const w of ['Sent it', 'Flash', 'Attempt']) expect(text(h)).toContain(w);
    expect(h).toContain('aria-label="When"');
    expect(h).toMatch(/aria-pressed="false"[^>]*>[\s\S]*?Like</);
    expect(text(h)).not.toContain('Your logs'); // that is the next section's
    expect(h).not.toContain('Sent on');
  });
  it('the When picker runs from the published day to the gym today', () => {
    const h = html(<SprayLogPanel problem={problem()} social={socialOf()} pending={[]} />);
    expect(h).toContain('min="2026-11-20"');
  });
  it('with a send of yours: the Sent line and day, and no Flash', () => {
    const h = html(<SprayLogPanel problem={problem()} social={socialOf({ sent: true, logs: [logOf()] })} pending={[]} />);
    expect(text(h)).toContain('Sent on Wed 9 Dec');
    expect(h).toContain('data-sent-line');
    expect(text(h)).not.toContain('Flash');
    expect(text(h)).toContain('Attempt');
  });
  it('a flash reads Flashed', () => {
    const h = html(<SprayLogPanel problem={problem()} social={socialOf({ sent: true, flashed: true, logs: [logOf({ result: 'flash', tries: 1 })] })} pending={[]} />);
    expect(text(h)).toContain('Flashed');
  });
  it('an attempt alone gives no Sent line and no Flash', () => {
    const h = html(<SprayLogPanel problem={problem()} social={socialOf({ logs: [logOf({ result: 'attempt', tries: 2 })] })} pending={[]} />);
    expect(h).not.toContain('data-sent-line');
    expect(text(h)).not.toContain('Flash');
  });
  it('a queued send shows Sent and the saved-on-phone line, and no Flash', () => {
    const h = html(<SprayLogPanel problem={problem()} social={socialOf()} pending={[queuedSend]} />);
    expect(h).toContain('data-sent-line');
    expect(text(h)).toContain("Saved on this phone. It sends when you're back online.");
    expect(text(h)).not.toContain('Flash');
  });
  it('Liked is pressed with the word', () => {
    const h = html(<SprayLogPanel problem={problem()} social={socialOf({ liked: true })} pending={[]} />);
    expect(text(h)).toContain('Liked');
    expect(h).toContain('aria-pressed="true"');
  });
  it('a hidden problem shows only the hidden line', () => {
    const h = html(<SprayLogPanel problem={problem({ hidden: true })} social={socialOf()} pending={[]} />);
    expect(text(h)).toContain('The gym hid this problem. Nobody can log or comment on it.');
    expect(h).not.toContain('Log this problem');
    expect(text(h)).not.toContain('Like');
    expect(text(h)).not.toContain('sends');
  });
  it('every button has the 44 px height and the focus ring', () => {
    const h = html(<SprayLogPanel problem={problem()} social={socialOf()} pending={[]} />);
    // The When chips are the shared picker's own (`vekt-chip`, 44 px in the stylesheet).
    const buttons = [...h.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]).filter((b) => !b.includes('data-log-when'));
    expect(buttons.length).toBeGreaterThanOrEqual(4);
    for (const b of buttons) {
      expect(b, b).toContain('min-h-11');
      expect(b, b).toContain('focus-visible:outline-2');
    }
  });
});

describe('vote control', () => {
  const sent = (you = {}) => html(<SprayLogPanel problem={problem()} social={socialOf({ sent: true, logs: [logOf()], ...you })} pending={[]} />);
  it('offers Vote to a climber who can vote and has not', () => {
    const t = text(sent({ canVote: true }));
    expect(t).toContain('Vote');
    expect(t).not.toContain('Change vote');
    expect(t).not.toContain('Remove my vote');
  });
  it('offers Change vote and Remove my vote once voted', () => {
    const t = text(sent({ canVote: true, vote: 5 }));
    expect(t).toContain('Change vote');
    expect(t).toContain('Remove my vote');
  });
  it('offers nothing when the climber cannot vote', () => {
    const t = text(sent({ canVote: false }));
    expect(t).not.toMatch(/\bVote\b/);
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
