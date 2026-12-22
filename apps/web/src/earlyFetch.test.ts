// The inline <script data-early-fetch> in index.html is the single source; run its text here.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
const scriptText = /<script data-early-fetch>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';

type Link = { rel?: string; as?: string; href?: string; crossOrigin?: string };

// `stored` is the gym (vekt.gym); `mapfirst` the stored switch (vekt.mapfirst). Each key reads only its own value.
function run(opts: { path?: string; search?: string; stored?: string | null; mapfirst?: string; throws?: boolean }) {
  const links: Link[] = [];
  const document = {
    createElement: () => ({}) as Link,
    head: { appendChild: (l: Link) => links.push(l) },
  };
  const location = { pathname: opts.path ?? '/', search: opts.search ?? '' };
  const localStorage = {
    getItem: (key: string) => {
      if (opts.throws) throw new Error('blocked');
      if (key === 'vekt.gym') return opts.stored ?? null;
      if (key === 'vekt.mapfirst') return opts.mapfirst ?? null;
      return null;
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
  it('map-first on: a sheet path preloads too, as the map is drawn under it', () => {
    const hrefs = ['/api/me?gym=sst', '/api/gyms/sst', '/api/gyms/sst/state'];
    expect(run({ path: '/settings', search: '?mapfirst=1', stored: 'sst' }).map((l) => l.href)).toEqual(hrefs);
    expect(run({ path: '/climb/c1', mapfirst: '1', stored: 'sst' }).map((l) => l.href)).toEqual(hrefs);
    expect(run({ path: '/settings/delete', mapfirst: '1', stored: 'sst' }).map((l) => l.href)).toEqual(hrefs);
  });

  it('map-first off: a sheet path is a page of its own, so nothing', () => {
    expect(run({ path: '/settings', search: '?mapfirst=0', stored: 'sst' })).toEqual([]);
    expect(run({ path: '/climb/c1', mapfirst: '0', stored: 'sst' })).toEqual([]);
    // Nothing stored and no link: the build's default, unset here, so off.
    expect(run({ path: '/climb/c1', stored: 'sst' })).toEqual([]);
  });

  it('the link wins over the stored switch', () => {
    expect(run({ path: '/settings', search: '?mapfirst=0', mapfirst: '1', stored: 'sst' })).toEqual([]);
  });

  it('map-first on: a path that is not a sheet still preloads nothing', () => {
    expect(run({ path: '/stack', mapfirst: '1', stored: 'sst' })).toEqual([]);
    expect(run({ path: '/climb/c1/x', mapfirst: '1', stored: 'sst' })).toEqual([]);
  });

  it('game-off gyms (memorial, katy) skip /state', () => {
    expect(run({ stored: 'memorial' }).map((l) => l.href)).toEqual(['/api/me?gym=memorial', '/api/gyms/memorial']);
    expect(run({ search: '?gym=katy' }).map((l) => l.href)).toEqual(['/api/me?gym=katy', '/api/gyms/katy']);
  });

  it('rejects unsafe gym values', () => {
    expect(run({ search: '?gym=../x' })).toEqual([]);
    expect(run({ stored: '<b>' })).toEqual([]);
  });
});
