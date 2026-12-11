import { describe, expect, it } from 'vitest';
import { externalHref } from './feel';

const ORIGIN = 'capacitor://localhost';
const BASE = 'https://vektclimb.com';

// The DOM resolves a.href against the page; these fakes take the resolved value.
const link = (href: string, opts: { target?: string; download?: boolean } = {}) => ({
  href,
  target: opts.target ?? '',
  hasAttribute: (name: string) => name === 'download' && !!opts.download,
});

const classify = (href: string, opts?: { target?: string; download?: boolean }) => externalHref(link(href, opts), ORIGIN, BASE);

describe('externalHref', () => {
  it('sends mailto: and tel: to the system as written', () => {
    expect(classify('mailto:vektclimb@gmail.com')).toBe('mailto:vektclimb@gmail.com');
    expect(classify('tel:+15555550100')).toBe('tel:+15555550100');
  });

  it('opens other-origin http(s) links in the browser', () => {
    expect(classify('https://plastic.app/route/1')).toBe('https://plastic.app/route/1');
    expect(classify('http://example.com/')).toBe('http://example.com/');
    expect(classify('https://example.com/a', { target: '_blank' })).toBe('https://example.com/a');
  });

  it('leaves same-origin app links to the router', () => {
    expect(classify(`${ORIGIN}/settings`)).toBeNull();
    expect(classify(`${ORIGIN}/privacy?x=1#top`)).toBeNull();
  });

  it('opens same-origin new-tab and /api links on the real site', () => {
    expect(classify(`${ORIGIN}/api/recap/abc`, { target: '_blank' })).toBe(`${BASE}/api/recap/abc`);
    expect(classify(`${ORIGIN}/api/recap/abc`)).toBe(`${BASE}/api/recap/abc`);
    expect(classify(`${ORIGIN}/terms`, { target: '_blank' })).toBe(`${BASE}/terms`);
  });

  it('ignores downloads and other schemes', () => {
    expect(classify('blob:capacitor://localhost/123', { download: true })).toBeNull();
    expect(classify('https://example.com/file.json', { download: true })).toBeNull();
    expect(classify('javascript:void(0)')).toBeNull();
    expect(classify('not a url')).toBeNull();
  });
});

describe('externalHref on Android (https://localhost)', () => {
  const droid = (href: string, opts: { target?: string } = {}) => externalHref(link(href, opts), 'https://localhost', BASE);
  it('keeps in-app links, sends /api and new-tab links to the API host, other sites out', () => {
    expect(droid('https://localhost/map')).toBeNull();
    expect(droid('https://localhost/api/export')).toBe(`${BASE}/api/export`);
    expect(droid('https://localhost/map', { target: '_blank' })).toBe(`${BASE}/map`);
    expect(droid('https://example.com/x')).toBe('https://example.com/x');
    expect(droid('https://localhost.evil.com/x')).toBe('https://localhost.evil.com/x');
  });
});
