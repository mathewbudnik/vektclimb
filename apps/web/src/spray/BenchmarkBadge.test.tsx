import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BenchmarkBadge } from './BenchmarkBadge';

describe('BenchmarkBadge', () => {
  it('says Benchmark in words, with a mark that is hidden from a screen reader', () => {
    const h = renderToStaticMarkup(<BenchmarkBadge />);
    expect(h).toContain('data-benchmark-badge');
    expect(h.replace(/<[^>]*>/g, '')).toBe('Benchmark');
    expect(h).toMatch(/<svg[^>]*aria-hidden="true"/);
  });
  it('has a small size for cards and a medium one for the problem page', () => {
    expect(renderToStaticMarkup(<BenchmarkBadge size="sm" />)).toContain('text-[13px]');
    expect(renderToStaticMarkup(<BenchmarkBadge size="md" />)).toContain('text-[15px]');
    expect(renderToStaticMarkup(<BenchmarkBadge />)).toContain('text-[15px]');
  });
});
