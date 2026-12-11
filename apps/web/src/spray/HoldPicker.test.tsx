import type { SprayRole } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HoldPicker } from './HoldPicker';
import { initPick, pick, type PickState } from './problemPick';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const order = [id(1), id(2), id(3)];
const html = (s: PickState) => renderToStaticMarkup(<HoldPicker order={order} state={s} dispatch={() => {}} />);
const withRole = (n: number, r: SprayRole) => pick(initPick(), { type: 'setRole', id: id(n), role: r });

describe('HoldPicker', () => {
  it('is a visible select labelled Choose a hold, with a row per hold in the given order', () => {
    const h = html(initPick());
    expect(h).toContain('Choose a hold');
    expect(h).not.toContain('sr-only');
    expect(h).toContain('data-hold-picker');
    expect(h.match(/<option/g)).toHaveLength(4);
    expect(h).toContain('Hold 1, not used');
    expect(h).toContain('Hold 3, not used');
  });
  it('options say the role each hold has', () => {
    expect(html(withRole(2, 'start'))).toContain('Hold 2, start');
    expect(html(withRole(3, 'finish'))).toContain('Hold 3, finish');
  });
  it('has the five buttons, 44 px with inset focus rings, disabled until a hold is chosen', () => {
    const h = html(initPick());
    const buttons = h.match(/<button[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(5);
    for (const b of buttons) {
      expect(b).toContain('min-h-11');
      expect(b).toContain('focus-visible:outline-offset-[-2px]');
      expect(b).toContain('disabled=""');
    }
    for (const w of ['Start', 'Hand', 'Foot', 'Finish', 'Not used']) expect(h).toContain(`>${w}<`);
  });
  it('marks the chosen hold\'s role as pressed', () => {
    const s = pick(withRole(2, 'foot'), { type: 'choose', id: id(2) });
    const h = html(s);
    expect(h).toMatch(/aria-pressed="true"[^>]*>Foot</);
    expect(h).not.toContain('disabled=""');
    expect(h).toContain(`selected=""`);
  });
});
