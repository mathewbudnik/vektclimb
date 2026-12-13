import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SetterFloor } from '@vekt/shared';
import { projector } from '@vekt/geometry';
import { GymFloorMap, PLASTIC_ANGLE, ageLine } from './GymFloorMap';
import { ClimbCard, initialsOf } from './ClimbCard';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 8, 18);

const wall = (id: string, x: number, setDate: number | null, climbs: SetterFloor['walls'][number]['climbs']): SetterFloor['walls'][number] => ({
  id,
  name: `Wall ${id}`,
  polyline: [[x, 100], [x + 80, 100], [x + 80, 110], [x, 110]],
  zone: null,
  labelAt: [x + 40, 105],
  parts: null,
  setDate,
  pending: false,
  climbs,
});

const floor: SetterFloor = {
  floorLines: [],
  pads: [],
  walls: [
    wall('a', 100, NOW - 64 * DAY, [
      { id: 'a1', colorId: 'purple', grade: 4, pin: [110, 112] },
      { id: 'a2', colorId: 'yellow', grade: 1, pin: [150, 112] },
      { id: 'a3', colorId: 'purple', grade: 7, pin: null },
    ]),
    wall('b', 600, NOW - 3 * DAY, [{ id: 'b1', colorId: 'yellow', grade: 2, pin: [620, 112] }]),
  ],
};
const colors = new Map([
  ['purple', { id: 'purple', name: 'Purple', hex: '#7f0f7e', hex2: null }],
  ['yellow', { id: 'yellow', name: 'Yellow', hex: '#fffd38', hex2: null }],
] as const) as never;

const map = (extra: Partial<Parameters<typeof GymFloorMap>[0]> = {}) =>
  renderToStaticMarkup(<GymFloorMap floor={floor} colors={colors} label={(_, g) => `V${g}`} nameOf={(n) => n} onWall={() => {}} now={NOW} {...extra} />);

describe('GymFloorMap', () => {
  it('paints walls like the real gym when it is told the gym, and leaves them plain otherwise', () => {
    // A gym with no colourway paints white and grey; no gym at all keeps the page's own tones.
    expect(map()).not.toContain('#DDE2DE');
    expect(map({ slug: 'memorial' })).toContain('#DDE2DE');
    // A picked wall is indigo, not its paint.
    expect(map({ slug: 'memorial', picked: new Set(['a', 'b']) })).not.toContain('#DDE2DE');
  });

  it('shows no climbs until a wall is picked', () => {
    expect(map()).not.toContain('data-dot=');
  });

  it('shows the picked wall’s placed climbs, and only that wall’s', () => {
    const html = map({ selectedWallId: 'a' });
    // a3 has no spot yet, so no dot (as on Plastic's map); its card still lists it.
    expect(html.match(/data-dot=/g)).toHaveLength(2);
    expect(html).not.toContain('data-dot="a3"');
    expect(html).not.toContain('data-dot="b1"');
    expect(html).toContain('data-picked-wall');
  });

  it('draws each dot at its climb’s own spot on the plan, as Plastic does', () => {
    const html = map({ selectedWallId: 'a' });
    const proj = projector({ angle: PLASTIC_ANGLE });
    const centre = (id: string) => {
      const m = html.match(new RegExp(`data-dot="${id}"[^>]*>.*?<rect data-pill="true" x="([-\\d.e]+)" y="([-\\d.e]+)" width="([-\\d.e]+)" height="([-\\d.e]+)"`));
      return [Number(m![1]) + Number(m![3]) / 2, Number(m![2]) + Number(m![4]) / 2];
    };
    for (const [id, pin] of [['a1', [110, 112]], ['a2', [150, 112]]] as const) {
      const [x, y] = proj(pin[0], pin[1], 0);
      expect(centre(id)[0]).toBeCloseTo(x, 6);
      expect(centre(id)[1]).toBeCloseTo(y, 6);
    }
  });

  it('draws the picked climb last, bright, and fades the rest', () => {
    const html = map({ selectedWallId: 'a', selectedClimbId: 'a1' });
    expect(html.indexOf('data-dot="a1"')).toBeGreaterThan(html.indexOf('data-dot="a2"'));
    expect(html).toMatch(/data-dot="a2" data-faded="true"/);
    expect(html).toContain('data-selected');
  });

  it('labels each wall with its name, set date and age, with no deadline words', () => {
    const html = map();
    expect(html).toContain('>Wall a<');
    expect(html).toContain('9+ weeks old');
    expect(html).toContain('3 days old');
    expect(html).not.toMatch(/due|overdue|left/i);
  });

  it('colours the age line when the caller knows the rotation', () => {
    const html = map({ ageToneOf: (_, days) => (days >= 56 ? 'red' : 'none') });
    expect(html).toMatch(/fill="var\(--color-age-red-text\)"[^>]*>9\+ weeks old/);
  });
});

describe('ageLine', () => {
  it('says the age as Plastic does', () => {
    expect(ageLine(NOW, NOW)).toBe('Set today');
    expect(ageLine(NOW - DAY, NOW)).toBe('1 day old');
    expect(ageLine(NOW - 8 * DAY, NOW)).toBe('1+ week old');
    expect(ageLine(NOW - 63 * DAY, NOW)).toBe('9+ weeks old');
  });
});

describe('ClimbCard', () => {
  const climb = {
    id: 'c1',
    grade: 'V1',
    hex: '#7f0f7e',
    hex2: null,
    setAt: Date.UTC(2026, 9, 1, 18),
    wallName: 'Hummingbird 11',
    setterName: 'Juliana',
    hasTags: false,
    hasMedia: false,
    placed: true,
    statusLabel: 'Complete',
  };
  const none = () => {};

  it('shows the date, grade, wall, marks, setter initials and status', () => {
    const html = renderToStaticMarkup(<ClimbCard climb={climb} onOpen={none} onStatus={none} onMenu={none} />);
    for (const text of ['Oct 1', '>V1<', 'Hummingbird 11', '>Ju<', 'Complete', 'More for V1 on Hummingbird 11']) expect(html).toContain(text);
    expect(html).toContain('data-mark="mapPin" data-on="true"');
    expect(html).not.toContain('data-mark="tag" data-on');
    expect(html).not.toContain('type="checkbox"');
  });

  it('shows a checkbox in select mode', () => {
    const html = renderToStaticMarkup(<ClimbCard climb={climb} onOpen={none} onStatus={none} onMenu={none} selectable selected onSelect={none} />);
    expect(html).toMatch(/type="checkbox"[^>]*checked/);
  });
});

describe('initialsOf', () => {
  it('writes initials as Plastic does', () => {
    expect(initialsOf('Juliana')).toBe('Ju');
    expect(initialsOf('Sam Setter')).toBe('SS');
  });
});
