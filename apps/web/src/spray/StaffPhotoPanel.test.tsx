import type { SprayWallPage } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../session';
import { publishError, uploadError } from './copy';
import { PanelBody } from './StaffPhotoPanel';

const noop = () => {};
const photo = (id: string) => ({ id, width: 2048, height: 1536, version: null });
const page = (over: Partial<SprayWallPage> = {}): SprayWallPage => ({
  gym: { slug: 'sst', name: 'Momentum Silver Street' },
  wall: { id: 'w1', name: '40° wall', angleDeg: 40, symmetric: false, status: 'draft', photo: null },
  canEdit: true,
  draftPhoto: null,
  angleLocked: false,
  pastCount: 0,
  reset: null,
  ...over,
});
const body = (over: Partial<Parameters<typeof PanelBody>[0]> = {}) =>
  renderToStaticMarkup(
    <PanelBody page={page()} stage="idle" error="" confirmRetire={false} draftUrl={{ url: 'blob:x', failed: false, retry: noop }} onPick={noop} onPublish={noop} onAskRetire={noop} onCancelRetire={noop} onRetire={noop} onEdit={noop} {...over} />,
  );
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

describe('StaffPhotoPanel body', () => {
  it('has both file inputs and only the first captures', () => {
    const h = body();
    const inputs = h.match(/<input[^>]*type="file"[^>]*>/g) ?? [];
    expect(inputs).toHaveLength(2);
    expect(inputs[0]).toContain('capture="environment"');
    expect(inputs[1]).not.toContain('capture');
    for (const i of inputs) expect(i).toContain('accept="image/*"');
    const t = text(h);
    expect(t.indexOf('Take a photo')).toBeLessThan(t.indexOf('Choose a photo'));
    expect(t).toContain('For staff');
  });
  it('says what the status is', () => {
    expect(text(body())).toContain("Draft: climbers can't see this wall yet.");
    const published = page({ wall: { ...page().wall, status: 'published' } });
    expect(text(body({ page: published }))).toContain('Published. Climbers signed in to VEKT can see it.');
  });
  it('shows the publish note and button only with a draft photo', () => {
    expect(body()).not.toContain('data-publish-photo');
    const h = body({ page: page({ draftPhoto: photo('d1') }) });
    expect(h).toContain('data-publish-photo');
    const t = text(h);
    expect(t).toContain('Publish this photo');
    expect(t).toContain('Check the photo shows only the wall, with no one in it. Climbers at Momentum Silver Street will see it once you publish.');
    expect(t).not.toContain('It replaces the current photo.');
  });
  it('adds the replace line when the wall already has a photo', () => {
    const p = page({ draftPhoto: photo('d1'), wall: { ...page().wall, status: 'published', photo: { ...photo('c1'), version: 1 } } });
    expect(text(body({ page: p }))).toContain('It replaces the current photo.');
    expect(text(body({ page: p }))).toContain('Publish this photo');
  });
  it('links to the hold editor only when the wall has a published photo', () => {
    expect(body()).not.toContain('data-mark-holds');
    const published = page({ wall: { ...page().wall, status: 'published', photo: { ...photo('c1'), version: 1 } } });
    const h = body({ page: published });
    const a = h.match(/<a[^>]*data-mark-holds[^>]*>/)?.[0] ?? '';
    expect(a).toContain('href="/spray/w1/holds"');
    expect(a).toContain('min-h-11');
    expect(a).toContain('focus-visible:outline-offset-[-2px]');
    expect(text(h)).toContain('Mark holds');
    expect(body({ page: page({ draftPhoto: photo('d1') }) })).not.toContain('data-mark-holds');
  });
  it('shows progress and every error line', () => {
    expect(body({ stage: 'preparing' })).toContain('role="status"');
    expect(text(body({ stage: 'preparing' }))).toContain('Preparing the photo');
    expect(text(body({ stage: 'uploading' }))).toContain('Uploading the photo');
    const lines = [...['too_large', 'metadata', 'bad_size', 'rate_limited', 'suspended', 'not_staff', 'zzz'].map((c) => uploadError(new ApiError(400, c))), publishError(new ApiError(409, 'no_photo')), publishError(new ApiError(500, 'x'))];
    for (const line of lines) {
      const h = body({ error: line });
      expect(h).toContain('role="alert"');
      expect(text(h)).toContain(line);
    }
  });
  it('has Edit name or angle and the retire confirm', () => {
    expect(text(body())).toContain('Edit name or angle');
    expect(text(body())).toContain('Retire this wall');
    const t = text(body({ confirmRetire: true }));
    expect(t).toContain("Retire 40° wall? Climbers won't see it any more, and it can't be brought back in the app.");
    expect(t).toContain('Retire');
    expect(t).toContain('Cancel');
  });
  it('shows a failed draft preview with Try again', () => {
    const t = text(body({ page: page({ draftPhoto: photo('d1') }), draftUrl: { url: null, failed: true, retry: noop } }));
    expect(t).toContain("Couldn't load the photo.");
    expect(t).toContain('Try again');
  });
});
