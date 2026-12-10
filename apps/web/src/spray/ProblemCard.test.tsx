import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { card, holdMap, PHOTO } from './browseFixtures';
import { ProblemCard } from './ProblemCard';

const noop = () => {};
const html = (c = card(), view: 'all' | 'mine' = 'all') =>
  renderToStaticMarkup(
    <ul>
      <ProblemCard card={c} href="/spray/problem/a1?list=photo%3Dp1" holds={holdMap()} photo={PHOTO} url="blob:abc" go={noop} view={view} />
    </ul>,
  );
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

describe('ProblemCard', () => {
  it('is one link to the problem with the list in its address', () => {
    const h = html();
    expect(h.match(/<a /g)).toHaveLength(1);
    expect(h).toContain('href="/spray/problem/a1?list=photo%3Dp1"');
    expect(h).toMatch(/<li[^>]*>\s*<a /);
  });
  it('names itself in one line', () => {
    expect(html()).toContain('aria-label="Quiet Otter, V4, Marked feet only, set by Sam"');
  });
  it('shows name, grade, foot rule, setter and date', () => {
    const t = text(html());
    expect(t).toContain('Quiet Otter');
    expect(t).toContain('V4 · Marked feet only');
    expect(t).toContain('Set by Sam · 2 Dec');
  });
  it('says A climber for an anonymous or gone setter', () => {
    expect(text(html(card({ setter: null })))).toContain('Set by A climber');
    expect(text(html(card({ setter: { userId: null, name: 'A climber' } })))).toContain('Set by A climber');
  });
  it('a custom foot rule reads as its words, V? as V?', () => {
    expect(text(html(card({ grade: null, footRule: { key: 'custom', text: 'Red feet' } })))).toContain('V? · Red feet');
  });
  it('marks a draft in Yours and a hidden problem', () => {
    const d = html(card({ status: 'draft', publishedAt: null }), 'mine');
    expect(text(d)).toContain('Draft');
    expect(d).toContain('aria-label="Quiet Otter, V4, Marked feet only, set by Sam, draft"');
    expect(text(html(card({ hidden: true })))).toContain('Hidden by the gym');
    expect(text(html())).not.toContain('Draft');
  });
  it('says how many holds were taken off', () => {
    expect(text(html(card({ gone: 1 })))).toContain('1 hold taken off');
    expect(text(html(card({ gone: 3 })))).toContain('3 holds taken off');
    expect(text(html())).not.toContain('taken off');
  });
  it('hides the thumbnail from assistive technology, and the grade stripe', () => {
    const h = html();
    expect(h).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(h).toMatch(/<span[^>]*data-stripe[^>]*aria-hidden="true"/);
  });
  it('is at least 96 px tall with a 44 px target and an inset focus ring', () => {
    const a = html().match(/<a [^>]*>/)?.[0] ?? '';
    expect(a).toContain('min-h-24');
    expect(a).toContain('focus-visible:outline-offset-[-2px]');
  });
  it('has no game words', () => {
    expect(text(html())).not.toMatch(/\b(xp|level|division|territory|ink|crown|scout|bounty|league)\b/i);
  });
});
