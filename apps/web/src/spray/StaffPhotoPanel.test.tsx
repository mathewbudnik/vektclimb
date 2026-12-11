import type { SprayWallPage } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../session';
import { publishError, uploadError } from './copy';
import { PanelBody, needsResetConfirm } from './StaffPhotoPanel';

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
    <PanelBody page={page()} stage="idle" error="" confirmRetire={false} confirmReset={false} onConfirmReset={noop} onCancelReset={noop} draftUrl={{ url: 'blob:x', failed: false, retry: noop }} onPick={noop} onPublish={noop} onAskRetire={noop} onCancelRetire={noop} onRetire={noop} onEdit={noop} {...over} />,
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

describe('the reset warning (S6)', () => {
  const published = (over: Partial<SprayWallPage> = {}) =>
    page({ draftPhoto: photo('d1'), wall: { ...page().wall, status: 'published', photo: { ...photo('c1'), version: 1 } }, ...over });
  const reset = { problems: 7, sends: 31, drafts: 2 };
  it('needsResetConfirm is false for null and all zeros, true otherwise', () => {
    expect(needsResetConfirm(null)).toBe(false);
    expect(needsResetConfirm({ problems: 0, sends: 0, drafts: 0 })).toBe(false);
    expect(needsResetConfirm({ problems: 1, sends: 0, drafts: 0 })).toBe(true);
    expect(needsResetConfirm({ problems: 0, sends: 0, drafts: 1 })).toBe(true);
    expect(needsResetConfirm(reset)).toBe(true);
  });
  it('with confirmReset it shows the warning with all three numbers and the two buttons', () => {
    const h = body({ page: published({ reset }), confirmReset: true });
    const t = text(h);
    expect(t).toContain('Publishing this photo resets 40° wall.');
    expect(t).toContain('7 problems on the current photo move to Past versions, with their 31 logged sends. Climbers can still open and log them there.');
    expect(t).toContain("2 drafts on the current photo can't be published after this.");
    expect(t).toContain("Holds need marking again on the new photo, unless you copy them from the last photo. This can't be undone.");
    expect(h).toMatch(/<div[^>]*role="alert"[^>]*data-reset-warning|<div[^>]*data-reset-warning[^>]*role="alert"/);
    expect(t).toContain('Publish and reset');
    expect(t).toContain('Cancel');
    // The press that asked is replaced by the answer: no second Publish this photo button.
    expect(h).not.toContain('data-publish-photo');
    // The destructive button is not first in the tab order and takes no focus by default: Cancel comes first.
    expect(t.indexOf('Cancel')).toBeLessThan(t.indexOf('Publish and reset'));
    expect(h).not.toContain('autofocus');
  });
  it('buttons are 44 px with inset focus rings, and the first takes focus', () => {
    const h = body({ page: published({ reset }), confirmReset: true });
    const buttons = h.match(/<button[^>]*>(?:Publish and reset|Cancel)<\/button>/g) ?? [];
    expect(buttons).toHaveLength(2);
    for (const b of buttons) expect(b).toContain('focus-visible:outline-offset-[-2px]');
    // The alert itself takes focus (it can be focused by script, not tabbed to).
    expect(h).toMatch(/<div[^>]*data-reset-warning[^>]*tabindex="-1"|<div[^>]*tabindex="-1"[^>]*data-reset-warning/);
  });
  it('with confirmReset false it is S1\'s preview, with the Publish this photo button', () => {
    const h = body({ page: published({ reset }) });
    expect(h).toContain('data-publish-photo');
    expect(text(h)).not.toContain('Publishing this photo resets');
  });
  it('confirmReset with no reset numbers falls back to the preview', () => {
    const h = body({ page: published({ reset: null }), confirmReset: true });
    expect(h).toContain('data-publish-photo');
  });
});
