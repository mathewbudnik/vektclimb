import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LogWhenPicker, whenLabel } from './LogWhenPicker';

const render = (value: string) =>
  renderToStaticMarkup(<LogWhenPicker value={value} onChange={() => {}} min="2026-09-10" max="2026-12-03" />);

describe('LogWhenPicker', () => {
  it('presses Today and shows no confirm line', () => {
    const html = render('today');
    expect(html).toMatch(/data-log-when="today"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/data-log-when="yesterday"[^>]*aria-pressed="false"/);
    expect(html).not.toContain('data-log-when-confirm');
  });
  it('presses Yesterday when the value is the day before max', () => {
    const html = render('2026-12-02');
    expect(html).toMatch(/data-log-when="yesterday"[^>]*aria-pressed="true"/);
    expect(html).toContain('Logging for Wed 2 Dec');
  });
  it('has a date input with min and max, holding a picked date', () => {
    const html = render('2026-11-20');
    expect(html).toMatch(/<input[^>]*type="date"/);
    expect(html).toContain('min="2026-09-10"');
    expect(html).toContain('max="2026-12-03"');
    expect(html).toContain('value="2026-11-20"');
    expect(html).toContain('Logging for Fri 20 Nov');
    expect(html).toMatch(/data-log-when="today"[^>]*aria-pressed="false"/);
  });
  it('shows "Pick a date" on the chip until a day is picked, then the day in words, with the input transparent over it', () => {
    const empty = render('today');
    expect(empty).toMatch(/data-log-when-label[^>]*>Pick a date</);
    expect(empty).toContain('aria-label="Pick a date"');
    expect(empty).toContain('opacity-0');
    expect(empty).toContain('h-11');
    const picked = render('2026-11-20');
    expect(picked).toMatch(/data-log-when-label[^>]*>Fri 20 Nov</);
    expect(picked).not.toMatch(/data-log-when-label[^>]*>Pick a date</);
  });
  it('names a day in words', () => expect(whenLabel('2026-12-02')).toBe('Wed 2 Dec'));
});
