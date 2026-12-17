import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SetterClimb } from '@vekt/shared';
import { CLIMB_LIST, ClimbList, climbListVariant, gradeSections, placesOf, rowClimbOf, stretchesOf, summaryLine, type ClimbListProps, type RowClimb } from './ClimbList';

const row = (over: Partial<RowClimb> = {}): RowClimb => ({ id: 'c1', grade: 'V4', gradeValue: 4, hex: '#F7941D', colourName: 'Orange', place: 3, setterName: 'Mathew Budnik', stretch: 0, done: false, placed: true, ...over });
const climb = (over: Partial<SetterClimb> = {}): SetterClimb => ({
  id: 'c1', setId: 's1', wallId: 'w1', colorId: 'co-1', grade: 4, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
  gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...over,
}) as SetterClimb;

type Btn = ReactElement<{ onClick?: () => void; 'aria-label'?: string; 'aria-pressed'?: boolean }>;

/** Every <button> in the tree, with the list's own components (hook-free) expanded. */
function buttons(node: ReactNode): Btn[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!isValidElement(node)) return [];
  const el = node as ReactElement<{ children?: ReactNode }>;
  if (typeof el.type === 'function') return buttons((el.type as (p: unknown) => ReactNode)(el.props));
  const own = el.type === 'button' ? [el as Btn] : [];
  return [...own, ...buttons(el.props.children)];
}

const html = (p: Partial<ClimbListProps> = {}) => renderToStaticMarkup(<ClimbList climbs={[row()]} summary="Comp Wall 17 · 1 climb" {...p} />);

describe('the switch between the two lists', () => {
  it('defaults to the ledger, and a dev build can ask for either', () => {
    expect(CLIMB_LIST).toBe('ledger');
    expect(climbListVariant(undefined)).toBe('ledger');
    expect(climbListVariant('board')).toBe('board');
    expect(climbListVariant('cards')).toBe('ledger');
  });
});

describe('ledger rows (A)', () => {
  it('shows the grade chip in the hold colour, the place and the setter’s initials, with no colour bar, wall or date', () => {
    const out = html({ variant: 'ledger' });
    expect(out).toContain('data-grade-chip="V4"');
    expect(out).toContain('3rd from left');
    expect(out).toContain('>MB<');
    expect(out).toContain('Comp Wall 17 · 1 climb');
    for (const gone of ['Not up yet', 'More for', 'data-mark', 'Status:']) expect(out).not.toContain(gone);
  });

  it('opens the climb from the row and toggles done from the tick, and nothing else is a button', () => {
    const opened: string[] = [];
    const ticked: string[] = [];
    const bs = buttons(ClimbList({ climbs: [row()], summary: '', variant: 'ledger', onOpen: (id) => opened.push(id), onDone: (id) => ticked.push(id) }));
    expect(bs).toHaveLength(2);
    bs[0]!.props.onClick!();
    bs[1]!.props.onClick!();
    expect(opened).toEqual(['c1']);
    expect(ticked).toEqual(['c1']);
    expect(bs[1]!.props['aria-label']).toBe('Orange V4 complete');
    expect(bs[1]!.props['aria-pressed']).toBe(false);
  });

  it('shows status as status: an empty ring when not set, a tick in the hold colour when complete', () => {
    expect(html({ variant: 'ledger', onDone: () => undefined })).toContain('data-tick="open"');
    const done = html({ variant: 'ledger', climbs: [row({ done: true })], onDone: () => undefined });
    expect(done).toContain('data-tick="done"');
    expect(done).toContain('aria-pressed="true"');
    expect(done).not.toContain('--setter-accent');
  });

  it('draws no buttons where nothing can be done (a gym Plastic still runs)', () => {
    expect(buttons(ClimbList({ climbs: [row({ done: true })], summary: '', variant: 'ledger' }))).toHaveLength(0);
    expect(html({ variant: 'ledger', climbs: [row({ done: true })] })).toContain('>Complete<');
  });

  it('says when a climb has no spot yet', () => {
    expect(html({ variant: 'ledger', climbs: [row({ placed: false })] })).toContain('3rd from left · no spot yet');
    expect(html({ variant: 'ledger', climbs: [row({ placed: false, place: null })] })).toContain('No spot yet');
  });

  it('in select mode the row picks the climb and the tick gives way to the pick mark', () => {
    const picked: string[] = [];
    const bs = buttons(ClimbList({ climbs: [row()], summary: '', variant: 'ledger', onOpen: (id) => picked.push(id), onDone: () => undefined, picked: new Set(['c1']) }));
    expect(bs).toHaveLength(1);
    expect(bs[0]!.props['aria-pressed']).toBe(true);
    expect(bs[0]!.props['aria-label']).toBe('Select Orange V4');
    bs[0]!.props.onClick!();
    expect(picked).toEqual(['c1']);
  });

  it('lights the climb last opened and keeps the hooks the page scrolls to and the e2e taps', () => {
    const out = html({ variant: 'ledger', lit: 'c1', onOpen: () => undefined });
    expect(out).toContain('id="climb-card-c1"');
    expect(out).toContain('data-climb-card="c1"');
    expect(out).toContain('data-lit="true"');
  });
});

describe('the stretch board (B)', () => {
  const climbs = [
    row({ id: 'a', place: 2, stretch: 0, grade: 'V2', done: true }),
    row({ id: 'b', place: 1, stretch: 0, grade: 'V1' }),
    row({ id: 'c', place: 3, stretch: 1, grade: 'V5', setterName: 'Juliana Reyes', placed: false }),
  ];

  it('puts each stretch on one row, its chips left to right, with the holder and a count', () => {
    const out = html({ variant: 'board', climbs });
    expect(out.match(/data-stretch=/g)).toHaveLength(2);
    expect(out.indexOf('data-grade-chip="V1"')).toBeLessThan(out.indexOf('data-grade-chip="V2"'));
    expect(out).toContain('>MB<');
    expect(out).toContain('>JR<');
    expect(out).toContain(">1 of 2<");
    expect(out).toContain('data-tick="done"');
    expect(out).toContain('data-unplaced');
  });

  it('opens a climb from its chip', () => {
    const opened: string[] = [];
    const bs = buttons(ClimbList({ climbs, summary: '', variant: 'board', onOpen: (id) => opened.push(id) }));
    expect(bs).toHaveLength(3);
    bs[2]!.props.onClick!();
    expect(opened).toEqual(['c']);
    expect(bs[0]!.props['aria-label']).toBe('Orange V1, 1st from left, not set');
  });

  it('cuts climbs with no stretch (Plastic’s) into runs of four', () => {
    const loose = Array.from({ length: 6 }, (_, i) => row({ id: `l${i}`, place: i + 1, stretch: null, setterName: null }));
    expect(stretchesOf(loose).map((s) => s.climbs.length)).toEqual([4, 2]);
    expect(html({ variant: 'board', climbs: loose })).toContain('Nobody yet');
  });
});

describe('zone, then grade', () => {
  it('cuts the climbs into grades, easiest first and no grade last, keeping their order inside a grade', () => {
    const climbs = [row({ id: 'a', grade: 'V5', gradeValue: 5 }), row({ id: 'b', grade: 'V?', gradeValue: null }), row({ id: 'c', grade: 'V2', gradeValue: 2 }), row({ id: 'd', grade: 'V5', gradeValue: 5 })];
    expect(gradeSections(climbs).map((g) => [g.label, g.climbs.map((c) => c.id)])).toEqual([
      ['V2', ['c']],
      ['V5', ['a', 'd']],
      ['No grade', ['b']],
    ]);
  });

  it('draws the zone header once, then a titled section per grade', () => {
    const out = html({ variant: 'ledger', climbs: [row({ id: 'a' }), row({ id: 'b', grade: 'V6', gradeValue: 6 })] });
    expect(out.match(/data-zone-header/g)).toHaveLength(1);
    expect(out.match(/data-grade-section=/g)).toHaveLength(2);
    expect(out).toContain('>V4 · 1<');
  });
});

describe('the list’s data', () => {
  it('counts the place from the left over the whole set', () => {
    const places = placesOf([climb({ id: 'x', pos: 5 }), climb({ id: 'y', pos: 1 }), climb({ id: 'z', pin: [10, 0] }), climb({ id: 'n' })]);
    expect([...places]).toEqual([
      ['y', 1],
      ['x', 2],
      ['z', 3],
    ]);
  });

  it('reads a climb into a row', () => {
    const r = rowClimbOf(climb({ status: 5, setterIds: ['st-1'], pin: [1, 2], stretch: 2 }), {
      colors: new Map([['co-1', { name: 'Orange', hex: '#F7941D' }]]),
      staffName: (id) => (id === 'st-1' ? 'Sam Lee' : undefined),
      kind: 'boulder',
      places: new Map([['c1', 4]]),
    });
    expect(r).toMatchObject({ grade: 'V4', gradeValue: 4, hex: '#F7941D', colourName: 'Orange', place: 4, setterName: 'Sam Lee', stretch: 2, done: true, placed: true });
  });

  it('names who holds an unfinished slot when nobody has set it yet', () => {
    const o = { colors: new Map(), staffName: (id: string) => (id === 'st-2' ? 'Kim Ortiz' : undefined), kind: 'boulder' as const, places: new Map() };
    expect(rowClimbOf(climb({ claimedBy: 'st-2' }), o).setterName).toBe('Kim Ortiz');
    expect(rowClimbOf(climb(), o).setterName).toBeNull();
  });

  it('says the shared facts once, leaving out placed and complete when every climb is', () => {
    expect(summaryLine('Comp Wall 17', [{ done: true, placed: true }, { done: false, placed: false }])).toBe('Comp Wall 17 · 2 climbs · 1 placed · 1 complete');
    expect(summaryLine(null, [{ done: true, placed: true }])).toBe('1 climb');
  });
});
