// Track M's web pieces: the downscale size, the refusal lines, and each slot hidden when media is off and drawn when on.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SetterClimb, SetterGym, SetterMediaItem, SetterSet, SetterWall } from '@vekt/shared';
import { KEYS, SetterError } from '../api';
import { MEDIA_KEYS, mediaErrorLine, readList } from '../apiMedia';
import { CameraButton } from './CameraButton';
import { ClimbMedia } from './ClimbMedia';
import { RowThumb } from './RowThumb';
import { SetPhotos } from './SetPhotos';
import { fitWithin } from './downscale';

const native = vi.hoisted(() => ({ on: false }));
vi.mock('../../native/platform', () => ({ isNative: () => native.on, API_BASE: 'https://vektclimb.com' }));

beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 }))));
afterEach(() => {
  vi.unstubAllGlobals();
  native.on = false;
});

const climb = { id: 'c1', setId: 's1', wallId: 'w' } as SetterClimb;
const other = { id: 'c2', setId: 's1', wallId: 'w' } as SetterClimb;
const set = { id: 's1', status: 'current' } as SetterSet;
const wall = { id: 'w', name: 'Wall', gymSlug: 'sst' } as SetterWall;
const item = (over: Partial<SetterMediaItem>): SetterMediaItem => ({
  id: 'm1', kind: 'climb_photo', climbId: 'c1', setId: 's1', contentType: 'image/jpeg', width: 2000, height: 1500, durationS: null, createdAt: 0,
  url: '/api/setter/media/m1/file?exp=1&sig=s', ...over,
});

function render(el: ReactElement, o: { enabled: boolean; climbItems?: SetterMediaItem[]; setItems?: SetterMediaItem[]; runByVekt?: boolean }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(MEDIA_KEYS.status, o.enabled);
  if (o.climbItems) qc.setQueryData(MEDIA_KEYS.climb('c1'), o.climbItems);
  if (o.setItems) qc.setQueryData(MEDIA_KEYS.set('s1'), o.setItems);
  qc.setQueryData(KEYS.gym('sst'), { runByVekt: o.runByVekt ?? true } as SetterGym);
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
}

describe('fitWithin', () => {
  it('shrinks the longest side to 2,000 px and keeps the shape', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1500, height: 2000 });
  });
  it('never makes a small photo bigger', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe('mediaErrorLine', () => {
  it('says what was wrong in plain words', () => {
    expect(mediaErrorLine(new SetterError(413, 'too_long'))).toMatch(/over 60 seconds/);
    expect(mediaErrorLine(new SetterError(413, 'too_large'))).toMatch(/12 MB/);
    expect(mediaErrorLine(new SetterError(403, 'not_yours', [], 'Alex'))).toMatch(/^Alex has this climb/);
    expect(mediaErrorLine(new Error('net'))).toMatch(/didn’t go through/);
  });
});

describe('readList', () => {
  it('a media_off answer switches media off and reads as empty', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"media_off"}', { status: 503 })));
    const qc = new QueryClient();
    qc.setQueryData(MEDIA_KEYS.status, true);
    expect(await readList(qc, '/sets/s1/media')).toEqual([]);
    expect(qc.getQueryData(MEDIA_KEYS.status)).toBe(false);
  });
});

describe('with media off', () => {
  it('every slot renders nothing', () => {
    const off = { enabled: false, climbItems: [item({})], setItems: [item({}), item({ id: 'm2', kind: 'set_photo', climbId: null })] };
    expect(render(<CameraButton slug="sst" climb={climb} readOnly={false} />, off)).toBe('');
    expect(render(<ClimbMedia slug="sst" climb={climb} readOnly={false} />, off)).toBe('');
    expect(render(<SetPhotos slug="sst" wall={wall} set={set} role="setter" />, off)).toBe('');
    expect(render(<RowThumb slug="sst" climb={climb} />, off)).toBe('');
  });
});

describe('with media on', () => {
  it('the camera button opens the camera on a phone, and hides when read only', () => {
    const html = render(<CameraButton slug="sst" climb={climb} readOnly={false} />, { enabled: true });
    expect(html).toContain('capture="environment"');
    expect(html).toContain('accept="image/*"');
    expect(html).toContain('Photo');
    expect(render(<CameraButton slug="sst" climb={climb} readOnly />, { enabled: true })).toBe('');
  });

  it('the climb editor shows photos, the video and the add buttons', () => {
    const html = render(<ClimbMedia slug="sst" climb={climb} readOnly={false} />, {
      enabled: true,
      climbItems: [item({}), item({ id: 'v1', kind: 'climb_video', contentType: 'video/mp4', durationS: 20, url: '/v' })],
    });
    expect(html).toContain('Photo 1 of this climb');
    expect(html).toContain('<video src="/v"');
    expect(html).toContain('20 seconds');
    expect(html).toContain('Add photo');
    expect(html).toContain('Replace video');
  });

  it('a stripped climb shows its media with no buttons', () => {
    const html = render(<ClimbMedia slug="sst" climb={climb} readOnly />, { enabled: true, climbItems: [item({})] });
    expect(html).toContain('Photo 1 of this climb');
    expect(html).not.toContain('Add photo');
    expect(html).not.toContain('Delete');
  });

  it('set photos: shown with an add button, or nothing on a Plastic gym with none', () => {
    const html = render(<SetPhotos slug="sst" wall={wall} set={set} role="setter" />, { enabled: true, setItems: [item({ id: 'm2', kind: 'set_photo', climbId: null })] });
    expect(html).toContain('Photo of the set');
    expect(html).toContain('Add another photo');
    expect(render(<SetPhotos slug="sst" wall={wall} set={set} role="setter" />, { enabled: true, setItems: [], runByVekt: false })).toBe('');
    expect(render(<SetPhotos slug="sst" wall={wall} set={null} role="setter" />, { enabled: true, setItems: [] })).toBe('');
  });

  it('row thumbs: a photo, an empty square beside it, nothing when the set has no photos', () => {
    const setItems = [item({})];
    expect(render(<RowThumb slug="sst" climb={climb} />, { enabled: true, setItems })).toContain('<img');
    expect(render(<RowThumb slug="sst" climb={other} />, { enabled: true, setItems })).toMatch(/^<span aria-hidden="true"/);
    expect(render(<RowThumb slug="sst" climb={climb} />, { enabled: true, setItems: [] })).toBe('');
  });

  it('in the phone app, photos and the video load from the API’s full address, not capacitor://localhost', () => {
    native.on = true;
    const full = 'https://vektclimb.com/api/setter/media/m1/file?exp=1&amp;sig=s';
    expect(render(<RowThumb slug="sst" climb={climb} />, { enabled: true, setItems: [item({})] })).toContain(`src="${full}"`);
    const html = render(<ClimbMedia slug="sst" climb={climb} readOnly />, {
      enabled: true,
      climbItems: [item({}), item({ id: 'v1', kind: 'climb_video', contentType: 'video/mp4', durationS: 20, url: '/v' })],
    });
    expect(html).toContain(`src="${full}"`);
    expect(html).toContain('<video src="https://vektclimb.com/v"');
  });
});
