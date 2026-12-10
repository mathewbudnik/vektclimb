import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../session';
import { wallError } from './copy';
import { WallForm } from './AddSprayWallSheet';

const noop = () => {};
const form = (over: Partial<Parameters<typeof WallForm>[0]> = {}) =>
  renderToStaticMarkup(<WallForm edit={false} name="" angle="" symmetric={false} angleLocked={false} busy={false} error="" onName={noop} onAngle={noop} onSymmetric={noop} onSubmit={noop} {...over} />);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

describe('WallForm', () => {
  it('has the labels, help line, mirrored switch and a disabled Add wall while empty', () => {
    const h = form();
    const t = text(h);
    expect(t).toContain('Name');
    expect(t).toContain('Angle');
    expect(t).toContain("How far the wall leans past vertical. It can't change once the wall is published.");
    expect(t).toContain('The holds are mirrored left to right');
    expect(t).toContain('Add wall');
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Add wall/);
    expect(h).toContain('maxLength="40"');
    expect(h).toContain('inputMode="numeric"');
    expect(h).toContain('outline-hidden');
  });
  it('enables the button once named, and says Save in edit mode', () => {
    const h = form({ name: 'A', angle: '40', edit: true });
    expect(h).not.toMatch(/<button[^>]*disabled=""[^>]*>Save/);
    expect(text(h)).toContain('Save');
  });
  it('disables the angle when locked', () => {
    const angleInput = (h: string) => h.match(/<input[^>]*type="number"[^>]*>/)?.[0] ?? '';
    expect(angleInput(form({ angleLocked: true, angle: '40' }))).toContain('disabled=""');
    expect(angleInput(form())).not.toContain('disabled=""');
  });
  it('shows each wallError in an alert', () => {
    for (const code of ['name_taken', 'wall_limit', 'name_not_allowed', 'invalid', 'angle_fixed', 'x']) {
      const line = wallError(new ApiError(409, code));
      const h = form({ error: line, name: 'A', angle: '40' });
      expect(h).toContain('role="alert"');
      expect(text(h)).toContain(line);
    }
  });
});
