import { createRootRoute } from '@tanstack/react-router';
import { describe, expect, it } from 'vitest';
import { setterRoutes } from '../routes';
import { afterStatus } from './afterStatus';

const pin = { x: 1, y: 2 };

describe('afterStatus', () => {
  it('opens Location when an unplaced climb moves past status 1', () => {
    expect(afterStatus({ status: 1, pin: null, tags: ['a'] }, 2)).toBe('location');
    expect(afterStatus({ status: 1, pin: null, tags: [] }, 5)).toBe('location');
  });

  it('opens Tags when a placed finished climb has no tags', () => {
    expect(afterStatus({ status: 2, pin, tags: [] }, 5)).toBe('tags');
    expect(afterStatus({ status: 2, pin, tags: [] }, 7)).toBe('tags');
  });

  it('opens nothing for status 1, an unfinished placed climb, or a placed and tagged one', () => {
    expect(afterStatus({ status: 2, pin: null, tags: [] }, 1)).toBeNull();
    expect(afterStatus({ status: 1, pin, tags: [] }, 4)).toBeNull();
    expect(afterStatus({ status: 2, pin, tags: ['crimp'] }, 5)).toBeNull();
  });
});

describe('the climb route’s ?row=', () => {
  const route = setterRoutes(createRootRoute()).find((r) => (r.options as { path?: string }).path === '/setter/$gym/climb/$climb')!;
  const parse = (search: Record<string, unknown>) => (route.options.validateSearch as (s: Record<string, unknown>) => unknown)(search);

  it('keeps a known row and ignores an unknown one', () => {
    expect(parse({ row: 'tags' })).toEqual({ row: 'tags' });
    expect(parse({ row: 'bogus' })).toEqual({});
  });
});
