// The board's drag seams in markup: every place is a drop target, your own slots and the pool carry the drag handle, and the buttons are all still there.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SetterClimb, SetterColor, SetterDay } from '@vekt/shared';
import { SlotChip } from './SlotChip';
import { StretchCards } from './WallBoard';

type DayWall = SetterDay['walls'][number];

const climb = (id: string, over: Partial<SetterClimb> = {}): SetterClimb => ({
  id, setId: 's', wallId: 'a', colorId: 'r', grade: 3, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
  gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...over,
});
const red: SetterColor = { id: 'r', name: 'Red', hex: '#ff0000', hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family: 'warm' };
const wall: DayWall = {
  id: 'a', name: 'Comp Wall a', structure: 'Comp Wall', wallOrder: 1, stretchSize: 2, targets: null, otherPending: null, live: [], ageDays: null, rotationWeeks: 8,
  stretches: [{ n: 0, staffId: 'me' }, { n: 1, staffId: 'z' }, { n: 2, staffId: null }],
  set: { id: 's', status: 'pending', climbs: [climb('mine', { claimedBy: 'me', stretch: 0, pos: 0 }), climb('theirs', { claimedBy: 'z', stretch: 1, pos: 0 })] },
};
const day = { me: 'me', names: { me: 'Mat', z: 'Zach' }, colors: [red] } as unknown as SetterDay;

const html = (overId: string | null = null, busy = false) =>
  renderToStaticMarkup(
    <StretchCards
      day={day}
      wall={wall}
      admin
      busy={busy}
      warned={new Set()}
      highlighted={new Set()}
      drag={(src) => ({ 'data-drag': src.kind })}
      overId={overId}
      colors={new Map([['r', red]])}
      kind="boulder"
      takeKind="boulder"
      tags={[]}
      on={{ onPlace: () => undefined, onSlot: () => undefined, onClaim: () => undefined, onAssign: () => undefined, onRelease: () => undefined, onTakeStretch: () => undefined }}
    />,
  );

describe('the board with drag', () => {
  it('marks every place of every stretch as a drop target, held by anyone or open', () => {
    const out = html();
    for (const spot of ['0:0', '0:1', '1:0', '1:1', '2:0', '2:1']) expect(out).toContain(`data-drop="${spot}"`);
  });

  it('only my own placed slot carries the drag handle, and not while busy', () => {
    expect(html().match(/data-drag="slot"/g)).toHaveLength(1);
    expect(html(null, true)).not.toContain('data-drag=');
  });

  it('rings the place being dragged over', () => {
    expect(html('0:1')).toMatch(/data-drop="0:1"[^>]*ring-2/);
    expect(html('0:1').match(/ring-2/g)).toHaveLength(1);
  });

  it('keeps the buttons: place, claim, assign, release', () => {
    const out = html();
    expect(out).toContain('aria-label="Place a slot in place 2"');
    expect(out).toContain('>Claim<');
    expect(out).toContain('Assign…');
    expect(out).toContain('Release stretch');
  });

  it('a chip spreads the drag handle onto its button and keeps the tap', () => {
    const chip = renderToStaticMarkup(<SlotChip climb={climb('p')} color={red} warned={false} highlighted={false} tags={[]} onClick={() => undefined} drag={{ 'data-drag': 'pool' }} />);
    expect(chip).toMatch(/<button[^>]*data-drag="pool"/);
  });
});
