import { describe, expect, it } from 'vitest';
import { INBOX_KINDS } from '@vekt/shared';
import { bellLabel, KIND_ICON, relativeTime } from './copy';

const NOW = 1_000_000_000_000;
const MIN = 60_000;
const HOUR = 60 * MIN;

describe('relativeTime', () => {
  it('reads from just now up to days', () => {
    expect(relativeTime(NOW - 20_000, NOW)).toBe('Just now');
    expect(relativeTime(NOW - 5 * MIN, NOW)).toBe('5 min ago');
    expect(relativeTime(NOW - 3 * HOUR - 10 * MIN, NOW)).toBe('3 h ago');
    expect(relativeTime(NOW - 30 * HOUR, NOW)).toBe('Yesterday');
    expect(relativeTime(NOW - 4 * 24 * HOUR, NOW)).toBe('4 days ago');
  });
  it('never reads a future time as negative', () => {
    expect(relativeTime(NOW + HOUR, NOW)).toBe('Just now');
  });
});

describe('bellLabel', () => {
  it('names the unread count only when there is one', () => {
    expect(bellLabel(0)).toBe('Notifications');
    expect(bellLabel(2)).toBe('Notifications, 2 unread');
  });
});

describe('KIND_ICON', () => {
  it('has an icon for every inbox kind', () => {
    for (const kind of INBOX_KINDS) expect(KIND_ICON[kind]).toBeTruthy();
  });
});
