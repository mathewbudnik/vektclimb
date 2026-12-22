import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// The map-first switch, as the safety bodies read it (map/mapFirst.ts): off unless a test turns it on.
const flags = vi.hoisted(() => ({ mapFirst: false }));
vi.mock('../map/mapFirst', async (orig) => ({ ...(await orig<typeof import('../map/mapFirst')>()), mapFirstOn: () => flags.mapFirst }));

const { BlockForm, ReportForm } = await import('./forms');
const { SafetyBody, safetyHead } = await import('../feed/glass/SafetyPage');
const { ReportSheet } = await import('../safety/ReportSheet');
const { BlockStep } = await import('../safety/PersonMenu');

const noop = () => {};
const wrap = (el: React.ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{el}</QueryClientProvider>).replace(/&#x27;/g, "'");

describe('ReportForm (one report form app-wide)', () => {
  it('a climb: the five reasons as one radio group, the first a tab stop, data-reason kept', () => {
    const h = wrap(<ReportForm target={{ type: 'climb', id: 'c1' }} onDone={noop} />);
    expect(h).toContain('role="radiogroup" aria-label="Why are you reporting this?"');
    expect(h.match(/role="radio"/g)).toHaveLength(5);
    expect(h.match(/data-reason="/g)).toHaveLength(5);
    expect(h).toMatch(/data-row="reason-loose_hold" role="radio" aria-checked="false" tabindex="0" data-reason="loose_hold"/);
    expect(h).toMatch(/data-row="reason-broken_hold" role="radio" aria-checked="false" tabindex="-1"/);
    expect(h).not.toContain('aria-pressed');
    // A climb's report takes a note from the start.
    expect(h).toContain('placeholder="Which hold? (optional)"');
  });
  it('a climber: seven reasons, no note until Something else', () => {
    const h = wrap(<ReportForm target={{ type: 'player', id: 'u2' }} onDone={noop} onBlock={noop} />);
    expect(h.match(/role="radio"/g)).toHaveLength(7);
    expect(h).not.toContain('<textarea');
  });
  it('Send is a glass button named Send, dimmed until a reason is picked; no underlined text buttons', () => {
    const h = wrap(<ReportForm target={{ type: 'list', id: 'l1' }} onDone={noop} />);
    expect(h).toMatch(/data-control="report-send" aria-label="Send" class="vekt-glass [^"]*opacity-40/);
    expect(h).not.toContain('underline');
  });
});

describe('BlockForm', () => {
  it('says what blocking does; Block in red, Cancel', () => {
    const h = wrap(<BlockForm userId="u2" onBlocked={noop} onCancel={noop} />);
    expect(h).toContain('data-block-step');
    expect(h).toContain("They won't be able to see your posts or reach you. They won't be told.");
    expect(h).toMatch(/data-control="block" aria-label="Block" class="vekt-glass [^"]*" style="color:var\(--ink-vermilion-text\)"/);
    expect(h).toContain('data-control="block-cancel"');
    expect(h).not.toContain('underline');
  });
});

describe('SafetyBody (the feed’s and projects’ safety page)', () => {
  it('draws the shared forms under data-safety-page', () => {
    const report = wrap(<SafetyBody safety={{ kind: 'comment', id: 'k1', name: 'Sam', step: 'report' }} onStep={noop} onSent={noop} onBack={noop} />);
    expect(report).toMatch(/^<div data-safety-page="report"><div data-report-form="comment">/);
    const block = wrap(<SafetyBody safety={{ kind: 'player', id: 'u2', name: 'Sam', step: 'block' }} onStep={noop} onSent={noop} onBack={noop} />);
    expect(block).toMatch(/^<div data-safety-page="block"><div data-block-step/);
  });

  it('deleting your comment on a session asks first, as on a climb: the comment quoted, a red Delete and Keep (D16)', () => {
    const safety = { kind: 'comment', id: 'k1', name: 'Sam', step: 'delete', body: 'Great send!', sessionId: 's1' } as const;
    const h = wrap(<SafetyBody safety={safety} onStep={noop} onSent={noop} onBack={noop} />);
    expect(h).toMatch(/^<div data-safety-page="delete"><div data-comment-confirm/);
    expect(h).toContain("This can’t be undone.");
    expect(h).toContain('>Great send!</p>');
    expect(h).toMatch(/data-control="delete" [^>]*aria-label="Delete comment"[^>]*style="color:var\(--ink-vermilion-text\)"[^>]*>Delete</);
    expect(h).toMatch(/data-control="keep" [^>]*aria-label="Keep comment"[^>]*>Keep</);
    expect(safetyHead(safety)).toEqual({ title: 'Delete comment' });
  });
});

describe('the old report and block bodies with the map-first switch', () => {
  it('off: the old bodies, as before', () => {
    flags.mapFirst = false;
    expect(wrap(<ReportSheet target={{ type: 'climb', id: 'c1' }} onDone={noop} />)).toMatch(/^<div class="flex flex-col gap-2"><div role="radiogroup"/);
    expect(wrap(<BlockStep userId="u2" onBlocked={noop} onCancel={noop} />)).toContain('underline');
  });
  it('on: the glass forms in their place, pulled out over the host sheet’s padding', () => {
    flags.mapFirst = true;
    const report = wrap(<ReportSheet target={{ type: 'player', id: 'u2' }} onDone={noop} onBlock={noop} />);
    expect(report).toMatch(/^<div class="-mx-4 -mt-4"><div data-report-form="player">/);
    expect(report).not.toContain('underline');
    const block = wrap(<BlockStep userId="u2" onBlocked={noop} onCancel={noop} />);
    expect(block).toMatch(/^<div class="-mx-4 -mt-4"><div data-block-step/);
    expect(block).not.toContain('underline');
    flags.mapFirst = false;
  });
});
