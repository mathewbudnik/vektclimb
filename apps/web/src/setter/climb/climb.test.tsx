// The add-a-climb dialog (pick a colour and grade, OK makes the climb) and the Plastic row list of the climb sheet.
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FeedbackClimb, SetterClimb, SetterColor, SetterGym, SetterStaff, SetterTag } from '@vekt/shared';
import { KEYS, editOf } from '../api';
import { MEDIA_KEYS } from '../apiMedia';
import { DATA_KEYS } from '../apiData';
import { FeedbackRow } from './FeedbackRow';
import { AddClimbDialog, addClimb } from '../AddClimbDialog';
import { ClimbRows, ClimbTop, SetterChoices, WallChoices, type RowFields } from './ClimbRows';
import { ClimbCard, SetterAvatar } from '../ClimbCard';
import { reapply } from './reapply';
import { ColourGradePicker, colourShort } from './ColourGradePicker';

const color = (id: string, name: string, hex: string): SetterColor => ({ id, name, hex, hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family: 'warm' });
const colors = [color('red', 'Red', '#e02020'), color('blk', 'Black', '#111111'), color('yel', 'Yellow', '#f5e400')];
const staff: SetterStaff[] = [
  { id: 'jul', email: 'j@x', name: 'Juliana', role: 'setter', joined: true },
  { id: 'zm', email: 'z@x', name: 'Zed', role: 'setter', joined: true },
];
const gym = { slug: 'sst', name: 'SST', role: 'setter', runByVekt: true, staleWeeks: 8, walls: [], colors, staff } as unknown as SetterGym;

const html = (el: ReactNode, o: { media?: boolean } = {}) => {
  const qc = new QueryClient();
  qc.setQueryData(KEYS.gym('sst'), gym);
  qc.setQueryData(MEDIA_KEYS.status, o.media ?? false);
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
};

type Btn = ReactElement<{ onClick?: () => void; 'aria-label'?: string; children?: ReactNode }>;
type Tappable = { onTap?: () => void; title?: unknown; checked?: boolean; options?: { value: unknown; label: ReactNode }[]; onChange?: (v: unknown) => void; children?: ReactNode };

/**
 * Every tap target in a rendered tree, for calling its onClick without a DOM: each <button>, and as a stand-in button
 * each of the kit's rows (CheckRow / SheetRow: its title and onTap) and each option of a segmented control.
 */
function buttons(node: ReactNode): Btn[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!isValidElement(node)) return [];
  const el = node as ReactElement<Tappable>;
  const p = el.props;
  const stand = (onClick: () => void, children: ReactNode) => createElement('button', { onClick }, children) as Btn;
  const own =
    el.type === 'button'
      ? [el as never as Btn]
      : p.onTap && typeof p.title === 'string'
        ? [stand(p.onTap, p.title)]
        : p.options && p.onChange
          ? p.options.map((o) => stand(() => p.onChange!(o.value), o.label))
          : [];
  return [...own, ...buttons(p.children)];
}

/** A button pressed (or not) named `name`: a kit row puts its title in a span, a segment puts it after its thumb. */
const pressed = (on: boolean, name: string) => new RegExp(`aria-pressed="${on}"[^>]*>(?:<span[^>]*></span>)?(?:<span[^>]*>)?${name}<`);
const textOf = (node: ReactNode): string =>
  Array.isArray(node) ? node.map(textOf).join('') : isValidElement(node) ? textOf((node.props as { children?: ReactNode }).children) : node == null || typeof node === 'boolean' ? '' : String(node);

const gymTags: SetterTag[] = [
  { id: 'tag-1', key: 'tag-1', name: 'League Boulder', type: 'custom', color: '#000000', icon: 'circle', builtin: false, retired: false },
  { id: 'holds-crimp', key: 'holds-crimp', name: 'Crimp', type: 'grip', color: '#e07b24', icon: 'hand-paper', builtin: true, retired: false },
];

beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 }))));

describe('add a climb: Select colour & grade', () => {
  it('shows colour circles with UD first, then grades with V? first, then OK', () => {
    const page = html(<AddClimbDialog slug="sst" wallId="w" setId="s1" onDone={() => undefined} onClose={() => undefined} />);
    expect(page).toContain('Select color &amp; grade');
    const circles = [...page.matchAll(/aria-label="(Undecided|Red|Black|Yellow)"/g)].map((m) => m[1]);
    expect(circles).toEqual(['Undecided', 'Red', 'Black', 'Yellow']);
    const grades = page.indexOf('>V?<');
    expect(grades).toBeGreaterThan(-1);
    expect(page.indexOf('>V0<')).toBeGreaterThan(grades);
    expect(page.indexOf('>V17<')).toBeGreaterThan(page.indexOf('>V13<'));
    expect(page).toMatch(/<button[^>]*>OK<\/button>/);
    expect(page).not.toMatch(/<button[^>]*disabled=""[^>]*>OK</);
  });

  it('starts undecided and uses Plastic’s two letters', () => {
    expect(colourShort('Red')).toBe('RD');
    expect(colourShort('Black')).toBe('BK');
    expect(colourShort('Purple')).toBe('PE');
    expect(colourShort('Yellow')).toBe('YW');
    const page = html(<AddClimbDialog slug="sst" wallId="w" setId="s1" onDone={() => undefined} onClose={() => undefined} />);
    expect(page).toMatch(/aria-pressed="true" aria-label="Undecided"/);
    expect(page).toMatch(/aria-pressed="true"[^>]*>V\?</);
  });

  it('with no set to add to, OK is off and says why', () => {
    const page = html(<AddClimbDialog slug="sst" wallId="w" setId={null} onDone={() => undefined} onClose={() => undefined} />);
    expect(page).toMatch(/<button[^>]*disabled=""[^>]*>OK</);
    expect(page).toContain('no set to add a climb to');
  });

  it('a picked colour and grade go into the climb OK makes', async () => {
    let colorId: string | null = null;
    let grade: number | null = null;
    const tree = () => ColourGradePicker({ colors, kind: 'boulder', colorId, grade, onColor: (c) => (colorId = c), onGrade: (g) => (grade = g) });
    buttons(tree()).find((b) => b.props['aria-label'] === 'Black')!.props.onClick!();
    buttons(tree()).find((b) => textOf(b.props.children) === 'V3')!.props.onClick!();
    expect([colorId, grade]).toEqual(['blk', 3]);

    const made = { id: 'new1', setId: 's1', wallId: 'w', colorId: 'blk', grade: 3, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null, gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null } satisfies SetterClimb;
    const fetch = vi.fn(async () => new Response(JSON.stringify(made), { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const climb = await addClimb('s1', colorId, grade);
    expect(climb.id).toBe('new1');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/setter/climbs');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ setId: 's1', colorId: 'blk', grade: 3 });
  });

  it('a rope wall’s grades read 5.x', () => {
    const page = renderToStaticMarkup(<ColourGradePicker colors={colors} kind="rope" colorId={null} grade={null} onColor={() => undefined} onGrade={() => undefined} />);
    expect(page).toContain('>5.?<');
    expect(page).toContain('>5.10a<');
    expect(page).not.toContain('>V0<');
  });
});

describe('the climb sheet as Plastic’s rows', () => {
  const value: RowFields = { colorId: 'red', grade: 1, setterIds: ['jul'], notes: 'Heel hook start', pin: [3, 4], tags: [], points: 120, benchmark: true, gem: false, name: null, risk: 1, intensity: 2, complexity: 0 };
  const rows = (o: Partial<Parameters<typeof ClimbRows>[0]> = {}, media = false) =>
    html(<ClimbRows climbId="c1" value={value} set={() => undefined} colors={colors} staff={staff} kind="boulder" readOnly={false} wall={null} others={[]} media={<span>photos</span>} tags={gymTags} {...o} />, { media });

  it('has Plastic’s rows in Plastic’s order, with Risk, Intensity and Complexity last', () => {
    const page = rows({}, true);
    const order = ['Red, V1', '>Setter<', '>Notes<', '>Location<', '>Media<', '>Tags<', '>Points<', '>Benchmark<', '>Gem<', '>Name<', '>Risk<', '>Intensity<', '>Complexity<'];
    const at = order.map((t) => page.indexOf(t));
    expect(at.every((i) => i > -1)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(page).not.toContain('Comments');
  });

  it('leaves Plastic’s extras off on a phone, and keeps the rest', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    try {
      const page = rows({}, true);
      for (const gone of ['>Points<', '>Benchmark<', '>Gem<', '>Risk<', '>Intensity<', '>Complexity<']) expect(page).not.toContain(gone);
      for (const kept of ['Red, V1', '>Setter<', '>Notes<', '>Location<', '>Media<', '>Tags<', '>Name<']) expect(page).toContain(kept);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shows what each row holds', () => {
    const page = rows();
    expect(page).toContain('Juliana');
    expect(page).toContain('Heel hook start');
    expect(page).toContain('120');
    expect(page).toMatch(/Location<\/span><span[^>]*><svg/); // the ✓
    expect(page).toMatch(/Benchmark<\/span><input type="checkbox"[^>]*checked=""/);
    expect(rows({ value: { ...value, pin: null } })).toContain('Not placed');
  });

  it('names the Tags summary from the gym’s tags', () => {
    expect(rows({ value: { ...value, tags: ['tag-1', 'holds-crimp'] } })).toContain('League Boulder, Crimp');
  });

  it('leaves Media out while media is off', () => {
    expect(rows({}, false)).not.toContain('>Media<');
  });

  it('a read-only climb can’t be ticked', () => {
    expect(rows({ readOnly: true })).toMatch(/type="checkbox"[^>]*disabled=""/);
  });

  it('a planned climb’s colour and grade say where to change them', () => {
    expect(rows({ planned: true, initiallyOpen: 'colour' })).toContain('Change them in Plan a day');
  });

  it('the Setter row opens on the gym’s setters with this climb’s marked', () => {
    const page = rows({ initiallyOpen: 'setter' });
    expect(page).toMatch(pressed(true, 'Juliana'));
    expect(page).toMatch(pressed(false, 'Zed'));
  });

  const choose = (ids: string[], mode: 'solo' | 'collab', name: string) => {
    const calls: unknown[][] = [];
    const tree = SetterChoices({ ids, staff, mode, onMode: () => undefined, set: (...a) => calls.push(a), readOnly: false });
    buttons(tree).find((b) => textOf(b.props.children) === name)!.props.onClick!();
    return calls;
  };

  it('Solo replaces the setter', () => {
    expect(choose(['jul'], 'solo', 'Zed')).toEqual([['setterIds', ['zm']]]);
  });

  it('Solo clears the setter when the picked one is tapped again', () => {
    expect(choose(['jul'], 'solo', 'Juliana')).toEqual([['setterIds', []]]);
  });

  it('Collab adds', () => {
    expect(choose(['jul'], 'collab', 'Zed')).toEqual([['setterIds', ['jul', 'zm']]]);
  });

  it('Collab removes', () => {
    expect(choose(['jul', 'zm'], 'collab', 'Zed')).toEqual([['setterIds', ['jul']]]);
  });

  it('starts on Solo with one setter and on Collab with two', () => {
    expect(rows({ initiallyOpen: 'setter' })).toMatch(pressed(true, 'Solo'));
    const page = rows({ initiallyOpen: 'setter', value: { ...value, setterIds: ['jul', 'zm'] } });
    expect(page).toMatch(pressed(true, 'Collab'));
    expect(page).toMatch(pressed(false, 'Solo'));
  });

  it('shows Collab when two setters are picked even though the mode is Solo', () => {
    const page = renderToStaticMarkup(<>{SetterChoices({ ids: ['jul', 'zm'], staff, mode: 'solo', onMode: () => undefined, set: () => undefined, readOnly: false })}</>);
    expect(page).toMatch(pressed(true, 'Collab'));
    expect(page).toMatch(pressed(false, 'Solo'));
  });

  it('the switch changes the mode', () => {
    let mode = '';
    buttons(SetterChoices({ ids: [], staff, mode: 'solo', onMode: (m) => (mode = m), set: () => undefined, readOnly: false })).find((b) => textOf(b.props.children) === 'Collab')!.props.onClick!();
    expect(mode).toBe('collab');
  });
});

describe('the card’s setter avatar', () => {
  const card = { id: 'c1', grade: 'V4', hex: '#000', hex2: null, setAt: null, wallName: 'Hummingbird 7', setterName: 'Juliana', hasTags: false, hasMedia: false, placed: false, statusLabel: 'Complete' };
  const noop = () => undefined;

  it('card avatar calls onSetter and not the card’s own open', () => {
    let setter = 0;
    const avatar = buttons(SetterAvatar({ setterName: 'Juliana', label: 'Change setter for V4 on Hummingbird 7', onSetter: () => setter++ }))[0]!;
    const e = { stopPropagation: vi.fn() };
    (avatar.props.onClick as unknown as (e: unknown) => void)(e);
    expect(setter).toBe(1);
    // The click stops here, so the card's own tap never sees it.
    expect(e.stopPropagation).toHaveBeenCalled();
  });

  it('is only a button when onSetter is given', () => {
    expect(renderToStaticMarkup(<ClimbCard climb={card} onOpen={noop} onStatus={noop} onMenu={noop} />)).not.toContain('Change setter for');
    expect(renderToStaticMarkup(<ClimbCard climb={card} onOpen={noop} onStatus={noop} onMenu={noop} onSetter={noop} />)).toContain('aria-label="Change setter for V4 on Hummingbird 7"');
  });

  it('a look-only card has no buttons that do nothing: no ⋮, the status as text, no tap area', () => {
    const page = renderToStaticMarkup(<ClimbCard climb={card} />);
    expect(page).not.toContain('<button');
    expect(page).not.toContain('More for');
    expect(page).toContain('Complete');
    // A past set in a VEKT-run gym: the card still opens, the status is only shown.
    const past = renderToStaticMarkup(<ClimbCard climb={card} onOpen={noop} onMenu={noop} />);
    expect(past).toContain('More for');
    expect(past).not.toContain('aria-label="Status: Complete"');
  });
});

describe('the climb sheet’s top line', () => {
  it('shows Date set, the status, ⋮ and ×', () => {
    const page = renderToStaticMarkup(
      <ClimbTop dateSet={Date.parse('2026-10-01T12:00:00Z')} onDate={() => undefined} status={{ value: 5, name: 'Complete' }} statusChoices={[{ status: 1, name: 'Not set' }, { status: 5, name: 'Complete' }]} onStatus={() => undefined} menu={[{ label: 'Release', onClick: () => undefined }]} onClose={() => undefined} />,
    );
    expect(page).toContain('Date set');
    expect(page).toContain('value="2026-10-01"');
    expect(page).toContain('aria-label="Status: Complete"');
    expect(page).toContain('aria-label="More"');
    expect(page).toContain('aria-label="Close"');
  });

  it('with nothing in ⋮ there is no ⋮, and without choices the status is only shown', () => {
    const page = renderToStaticMarkup(<ClimbTop dateSet={null} status={{ value: 1, name: 'Not set' }} menu={[]} onClose={() => undefined} />);
    expect(page).not.toContain('aria-label="More"');
    expect(page).toMatch(/<span[^>]*aria-label="Status: Not set"/);
  });
});

describe('moving a climb to another wall', () => {
  const value: RowFields = { colorId: 'red', grade: 1, setterIds: ['jul'], notes: null, pin: [3, 4], tags: [], points: null, benchmark: false, gem: false, name: null, risk: 0, intensity: 0, complexity: 0 };
  const home = { id: 'w13', name: 'Hummingbird 13' };
  const choices = [{ id: 'w12', name: 'Hummingbird 12' }];
  const rows = (o: Partial<Parameters<typeof ClimbRows>[0]> = {}) =>
    html(<ClimbRows climbId="c1" value={value} set={() => undefined} colors={colors} staff={staff} kind="boulder" readOnly={false} wall={null} others={[]} media={null} tags={gymTags} {...o} />);

  it('a Wall row sits before Location and names the climb’s wall', () => {
    const page = rows({ move: { wallId: 'w13', home, choices, onWall: () => undefined } });
    const at = ['>Notes<', '>Wall<', '>Location<'].map((t) => page.indexOf(t));
    expect(at.every((i) => i > -1)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(page).toMatch(/>Wall<\/span><span[^>]*>Hummingbird 13</);
  });

  it('the entry sheet, which passes no walls, has no Wall row', () => {
    expect(rows()).not.toContain('>Wall<');
  });

  it('offers the climb’s own wall and the walls set the same day; a tap picks one', () => {
    let picked = '';
    const tree = WallChoices({ wallId: 'w13', home, choices, onWall: (id) => (picked = id), disabled: false });
    const page = renderToStaticMarkup(tree);
    expect(page).toMatch(pressed(true, 'Hummingbird 13'));
    expect(page).toMatch(pressed(false, 'Hummingbird 12'));
    buttons(tree).find((b) => textOf(b.props.children) === 'Hummingbird 12')!.props.onClick!();
    expect(picked).toBe('w12');
  });

  it('says so when no other wall was set that day', () => {
    expect(renderToStaticMarkup(WallChoices({ wallId: 'w13', home, choices: [], onWall: () => undefined, disabled: false }))).toContain('No other wall has a set from the same day.');
  });

  it('a climb climbers have logged says why it stays and offers no other wall', () => {
    const page = renderToStaticMarkup(WallChoices({ wallId: 'w13', home, choices, logged: true, onWall: () => undefined, disabled: false }));
    expect(page).toContain('Climbers have logged this climb on Hummingbird 13');
    expect(page).not.toContain('Hummingbird 12');
  });

  it('once another wall is picked, Location says it is placed after saving, not on the old wall', () => {
    const page = rows({ value: { ...value, pin: null }, move: { wallId: 'w12', home, choices, onWall: () => undefined }, initiallyOpen: 'location' });
    expect(page).toMatch(/>Wall<\/span><span[^>]*>Hummingbird 12</);
    expect(page).toContain('Place it on Hummingbird 12 after saving.');
    expect(page).not.toContain('Loading the wall');
  });
});

describe('a save someone else beat', () => {
  const climb: SetterClimb = { id: 'c1', setId: 's13', wallId: 'w13', colorId: 'red', grade: 4, status: 5, setterIds: ['jul'], tags: ['holds-crimp'], risk: 0, intensity: 0, complexity: 0, notes: null, name: null, gem: false, benchmark: false, points: null, pin: [3, 4], dateSet: null, live: true, stripped: false, version: 3, claimedBy: null, stretch: null, pos: null };

  it('the form fills from the climb, wall included', () => {
    expect(editOf(climb)).toMatchObject({ wallId: 'w13', version: 3 });
  });

  it('keeps their save and puts the setter’s change back on top, at their version', () => {
    const mine = { ...editOf(climb), wallId: 'w12', pin: null };
    const theirs = { ...climb, notes: 'by the arete', version: 4 };
    expect(reapply(climb, mine, theirs)).toEqual({ ...editOf(theirs), wallId: 'w12', pin: null });
  });

  it('a field both changed takes the setter’s value; fields only they changed keep theirs', () => {
    const mine = { ...editOf(climb), grade: 6, gem: true };
    const theirs = { ...climb, grade: 5, tags: [], version: 4 };
    expect(reapply(climb, mine, theirs)).toMatchObject({ grade: 6, gem: true, tags: [], version: 4 });
  });

  it('a spot picked on a wall they moved the climb away from is dropped', () => {
    const mine = { ...editOf(climb), pin: [9, 9] as [number, number] };
    const theirs = { ...climb, wallId: 'w12', setId: 's12', pin: null, version: 4 };
    expect(reapply(climb, mine, theirs)).toMatchObject({ wallId: 'w12', pin: null });
  });
});

describe('the Comments & ratings row', () => {
  const entry: FeedbackClimb = {
    id: 'live1', setterClimbId: 'c1', wallName: 'Wall 3', colorName: 'Red', hex: '#e02020', hex2: null, grade: 4, consensus: 4,
    votes: { easier: 1, asSet: 2, harder: 0 }, sends: 4, tries: 9, setterTags: [], climberStyles: {}, reactions: { fire: 2, wow: 1 }, setters: [], mine: false,
  };
  const show = (climbs: FeedbackClimb[], stripped = false) => {
    const qc = new QueryClient();
    qc.setQueryData(DATA_KEYS.feedback('sst', false), { climbs });
    return renderToStaticMarkup(<QueryClientProvider client={qc}><FeedbackRow slug="sst" climbId="c1" stripped={stripped} /></QueryClientProvider>);
  };

  it('does not wait for feedback it can’t read with no signal', () => {
    onlineManager.setOnline(false);
    const page = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><FeedbackRow slug="sst" climbId="c1" /></QueryClientProvider>);
    onlineManager.setOnline(true);
    expect(page).toContain('Couldn’t load climber feedback.');
  });

  it('is left out on a stripped climb', () => {
    expect(show([entry], true)).toBe('');
    expect(show([], true)).not.toContain('Comments');
  });

  it('shows sends and votes', () => {
    const page = show([entry]);
    expect(page).toContain('Comments &amp; ratings');
    expect(page).toContain('4 sends');
    expect(page).toContain('9 tries');
    expect(page).toContain('Easier 1 · As set 2 · Harder 0');
    expect(page).toContain('3 reactions');
    expect(page).not.toMatch(/Soft|Solid|Hard /);
  });

  it('words the lean as Reports does', () => {
    expect(show([entry])).toContain('Climbers say V4: as set (3 votes)');
    expect(show([{ ...entry, consensus: null, votes: { easier: 0, asSet: 0, harder: 2 } }])).toContain('Climbers lean harder (2 votes)');
  });

  it('says so when the climb has no live climb yet', () => {
    expect(show([{ ...entry, setterClimbId: 'other' }])).toContain('Climbers see this climb once it’s published.');
  });

  it('says there are no votes once, with no row of zeros, when climbs are sent but not voted on', () => {
    const page = show([{ ...entry, consensus: null, votes: { easier: 0, asSet: 0, harder: 0 } }]);
    expect(page).toContain('4 sends');
    expect(page).toContain('No grade votes yet');
    expect(page).not.toContain('Easier 0');
  });

  it('says so when a live climb has nothing logged', () => {
    const page = show([{ ...entry, sends: 0, tries: 0, consensus: null, votes: { easier: 0, asSet: 0, harder: 0 }, reactions: {} }]);
    expect(page).toContain('No sends or grade votes yet.');
    expect(page).not.toContain('Easier');
  });

  it('is a row on the climb sheet, after Name and before the scales, only when given', () => {
    const value: RowFields = { colorId: 'red', grade: 1, setterIds: [], notes: null, pin: null, tags: [], points: null, benchmark: false, gem: false, name: null, risk: 1, intensity: 2, complexity: 0 };
    const sheet = (feedback?: ReactNode) =>
      html(<ClimbRows climbId="c1" value={value} set={() => undefined} colors={colors} staff={staff} kind="boulder" readOnly={false} wall={null} others={[]} media={null} tags={[]} feedback={feedback} />);
    const page = sheet(<span>FB</span>);
    expect(page.indexOf('>Name<')).toBeLessThan(page.indexOf('FB'));
    expect(page.indexOf('FB')).toBeLessThan(page.indexOf('>Risk<'));
    expect(sheet()).not.toContain('FB');
  });
});
