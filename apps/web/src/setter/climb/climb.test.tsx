// The add-a-climb dialog (pick a colour and grade, OK makes the climb) and the Plastic row list of the climb sheet.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SetterClimb, SetterColor, SetterGym, SetterStaff } from '@vekt/shared';
import { KEYS } from '../api';
import { MEDIA_KEYS } from '../apiMedia';
import { AddClimbDialog, addClimb } from '../AddClimbDialog';
import { ClimbRows, ClimbTop, type RowFields } from './ClimbRows';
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

/** Every <button> element in a rendered tree, for calling its onClick without a DOM. */
function buttons(node: ReactNode): ReactElement<{ onClick?: () => void; 'aria-label'?: string; children?: ReactNode }>[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!isValidElement(node)) return [];
  const el = node as ReactElement<{ children?: ReactNode }>;
  return [...(el.type === 'button' ? [el as never] : []), ...buttons(el.props.children)];
}
const textOf = (node: ReactNode): string =>
  Array.isArray(node) ? node.map(textOf).join('') : isValidElement(node) ? textOf((node.props as { children?: ReactNode }).children) : node == null || typeof node === 'boolean' ? '' : String(node);

beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 }))));

describe('add a climb: Select colour & grade', () => {
  it('shows colour circles with UD first, then grades with V? first, then OK', () => {
    const page = html(<AddClimbDialog slug="sst" wallId="w" setId="s1" onDone={() => undefined} onClose={() => undefined} />);
    expect(page).toContain('Select colour &amp; grade');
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
    html(<ClimbRows climbId="c1" value={value} set={() => undefined} colors={colors} staff={staff} kind="boulder" readOnly={false} wall={null} others={[]} media={<span>photos</span>} {...o} />, { media });

  it('has Plastic’s rows in Plastic’s order, with Risk, Intensity and Complexity last', () => {
    const page = rows({}, true);
    const order = ['Red, V1', '>Setter<', '>Notes<', '>Location<', '>Media<', '>Tags<', '>Points<', '>Benchmark<', '>Gem<', '>Name<', '>Risk<', '>Intensity<', '>Complexity<'];
    const at = order.map((t) => page.indexOf(t));
    expect(at.every((i) => i > -1)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(page).not.toContain('Comments');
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
    expect(page).toMatch(/aria-pressed="true"[^>]*>Juliana</);
    expect(page).toMatch(/aria-pressed="false"[^>]*>Zed</);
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
