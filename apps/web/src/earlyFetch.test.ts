// The inline <script data-early-fetch> in index.html is the single source; run its text here.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
const scriptText = /<script data-early-fetch>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';

type Link = { rel?: string; as?: string; href?: string; crossOrigin?: string };

function run(opts: { path?: string; search?: string; stored?: string | null; throws?: boolean }) {
  const links: Link[] = [];
  const document = {
    createElement: () => ({}) as Link,
    head: { appendChild: (l: Link) => links.push(l) },
  };
  const location = { pathname: opts.path ?? '/', search: opts.search ?? '' };
  const localStorage = {
    getItem: () => {
      if (opts.throws) throw new Error('blocked');
      return opts.stored ?? null;
    },
  };
  new Function('document', 'location', 'localStorage', scriptText)(document, location, localStorage);
  return links;
}

describe('early fetch script', () => {
  it('exists in index.html', () => expect(scriptText).not.toBe(''));

  it('preloads the three map calls for the stored gym', () => {
    const links = run({ stored: 'sst' });
    expect(links.map((l) => l.href)).toEqual(['/api/me?gym=sst', '/api/gyms/sst', '/api/gyms/sst/state']);
    for (const l of links) {
      expect(l.rel).toBe('preload');
      expect(l.as).toBe('fetch');
      expect(l.crossOrigin).toBe('anonymous');
    }
  });

  it('prefers ?gym= over the stored gym', () => {
    expect(run({ search: '?gym=katy', stored: 'sst' })[1]?.href).toBe('/api/gyms/katy');
  });

  it('does nothing off the map path', () => expect(run({ path: '/stack', stored: 'sst' })).toEqual([]));
  it('does nothing with no gym', () => expect(run({})).toEqual([]));
  it('swallows blocked storage', () => expect(run({ throws: true })).toEqual([]));
  it('rejects unsafe gym values', () => {
    expect(run({ search: '?gym=../x' })).toEqual([]);
    expect(run({ stored: '<b>' })).toEqual([]);
  });
});
