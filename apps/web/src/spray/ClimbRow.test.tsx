import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { card } from './browseFixtures';
import { ClimbRow } from './ClimbRow';

const html = (c = card()) =>
  renderToStaticMarkup(
    <ul>
      <ClimbRow card={c} href="/spray/problem/a1?list=x" go={() => {}} />
    </ul>,
  );
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

describe('ClimbRow', () => {
  it('is one link with the name, setter, counts, date and grade, and no photo', () => {
    const h = html(card({ likes: 1, sends: 2, comments: 3 }));
    expect(h.match(/<a /g)).toHaveLength(1);
    expect(h).toContain('href="/spray/problem/a1?list=x"');
    expect(h).toContain('data-problem-card="a1"');
    expect(h).toContain('aria-label="Quiet Otter, V4, Marked feet only, set by Sam, 2 sends"');
    expect(h).not.toContain('<image');
    const t = text(h);
    expect(t).toContain('Quiet Otter Sam');
    expect(t).toContain('1 likes 2 sends 3 comments · 2 Dec');
    expect(t.trim().endsWith('V4')).toBe(true);
    expect(t).not.toContain('Set by');
  });
  it('counts 0 comments when the server sends none, V? for no grade, A climber for no setter', () => {
    const t = text(html(card({ grade: null, setter: null })));
    expect(t).toContain('0 comments');
    expect(t).toContain('V?');
    expect(t).toContain('A climber');
  });
  it('keeps the sent mark, benchmark, draft, hidden and holds-taken-off lines', () => {
    expect(html(card({ sent: true }))).toContain('data-sent');
    expect(html()).not.toContain('data-sent');
    expect(html(card({ benchmark: true }))).toContain('data-benchmark-badge');
    expect(text(html(card({ status: 'draft', publishedAt: null })))).toContain('Draft');
    expect(text(html(card({ hidden: true })))).toContain('Hidden by the gym');
    expect(text(html(card({ gone: 2 })))).toContain('2 holds taken off');
  });
});
