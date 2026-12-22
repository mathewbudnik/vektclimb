import { describe, expect, it, vi } from 'vitest';
import { fieldKeepsEscape } from './escape';

const key = (target: unknown, isComposing = false) => ({ isComposing, target: target as EventTarget, preventDefault: vi.fn() });

describe('fieldKeepsEscape', () => {
  it('a comment box holding a draft keeps the first Escape: it leaves the box, marked handled, and nothing closes', () => {
    const box = { tagName: 'TEXTAREA', value: 'Great beta', blur: vi.fn() };
    const e = key(box);
    expect(fieldKeepsEscape(e)).toBe(true);
    expect(box.blur).toHaveBeenCalledOnce();
    expect(e.preventDefault).toHaveBeenCalledOnce();
  });

  it('an IME cancelling what is being typed keeps it', () => {
    expect(fieldKeepsEscape(key(null, true))).toBe(true);
  });

  it('an empty box, a switch or the page itself lets Escape close as before', () => {
    expect(fieldKeepsEscape(key({ tagName: 'TEXTAREA', value: '', blur: vi.fn() }))).toBe(false);
    expect(fieldKeepsEscape(key({ tagName: 'INPUT', type: 'checkbox', value: 'on', blur: vi.fn() }))).toBe(false);
    expect(fieldKeepsEscape(key({ tagName: 'BODY' }))).toBe(false);
  });
});
