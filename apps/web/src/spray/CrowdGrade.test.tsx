import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CrowdGrade } from './CrowdGrade';

const text = (el: React.ReactElement) => renderToStaticMarkup(el).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const hist = [
  { grade: 5, at: Date.UTC(2026, 11, 9, 18) },
  { grade: 4, at: Date.UTC(2026, 11, 3, 18) },
];

describe('CrowdGrade', () => {
  it('shows the set grade, the crowd grade and the history, newest first with the first row as Set as', () => {
    const t = text(<CrowdGrade grade={5} crowd={{ grade: 5, votes: 7, spread: null }} history={hist} voted={null} />);
    expect(t).toContain('Set as V5');
    expect(t).toContain('Climbers say V5 · 7 votes');
    expect(t).toContain('Grade history');
    expect(t.indexOf('Changed to V5 · 9 Dec')).toBeLessThan(t.indexOf('Set as V4 · 3 Dec'));
  });
  it('under 3 votes has no number', () => {
    const t = text(<CrowdGrade grade={4} crowd={{ grade: null, votes: 2, spread: null }} history={[]} voted={null} />);
    expect(t).toContain('2 of 3 votes in');
    expect(t).not.toContain('Climbers say');
    expect(t).not.toContain('Grade history');
  });
  it('shows the spread only when given, as text rows', () => {
    const spread = [{ grade: 4, n: 2 }, { grade: 5, n: 4 }];
    const t = text(<CrowdGrade grade={4} crowd={{ grade: 5, votes: 6, spread }} history={[]} voted={5} />);
    expect(t).toContain('V4 · 2');
    expect(t).toContain('V5 · 4');
    expect(text(<CrowdGrade grade={4} crowd={{ grade: 5, votes: 6, spread: null }} history={[]} voted={null} />)).not.toContain('V4 · 2');
  });
  it('a V? problem reads Set as V?', () => {
    expect(text(<CrowdGrade grade={null} crowd={{ grade: null, votes: 0, spread: null }} history={[]} voted={null} />)).toContain('Set as V?');
  });
  it('says what you voted', () => {
    expect(text(<CrowdGrade grade={4} crowd={{ grade: null, votes: 1, spread: null }} history={[]} voted={6} />)).toContain('You voted V6');
  });
});
