// The wall line editor: its three modes, Save needing two points, and a seeded wall getting the note instead.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AdminWall, GymDrawing } from '@vekt/shared';
import { KEYS } from '../api';
import { ADMIN_KEYS } from '../apiAdmin';
import { GymDrawing as Floor } from './GymDrawing';
import { REDRAW_HELP, WallLineEditor, WallLineScreen, canSaveLine } from './WallLineScreen';
import { wallFacts } from './WallsAdminScreen';

vi.mock('@tanstack/react-router', async (orig) => ({
  ...(await orig<object>()),
  useParams: () => ({ gym: 'sst', wall: 'wv1' }),
  useNavigate: () => () => undefined,
  Link: ({ children }: { children: unknown }) => <a>{children as never}</a>,
}));

// The shell needs a router for its nav; the screen's own content is what is checked here.
vi.mock('../SetterShell', async (orig) => ({
  ...(await orig<object>()),
  SetterShell: ({ title, children }: { title: string; children: never }) => (
    <main>
      <h1>{title}</h1>
      {children}
    </main>
  ),
}));

const drawing: GymDrawing = { frame: [1000, 600], walls: [], pads: [], floorLines: [] };
const noop = () => undefined;
const html = (saved: [number, number][]) => renderToStaticMarkup(<WallLineEditor drawing={drawing} saved={saved} busy={false} error={null} onSave={noop} />);

describe('wall line editor', () => {
  it('shows the Move, Turn and Redraw modes', () => {
    const h = html([[0, 0], [100, 0]]);
    for (const m of ['Move', 'Turn', 'Redraw']) expect(h).toContain(`>${m}</button>`);
    expect(h).toContain('Shift: move 10 at a time');
  });

  it('can be saved with two points and not with fewer', () => {
    expect(canSaveLine([])).toBe(false);
    expect(canSaveLine([[1, 1]])).toBe(false);
    expect(canSaveLine([[0, 0], [20, 0]])).toBe(true);
    expect(html([[5, 5]])).toMatch(/<button[^>]*disabled=""[^>]*>Save line<\/button>/);
    expect(html([[0, 0], [100, 0]])).not.toMatch(/<button[^>]*disabled=""[^>]*>Save line<\/button>/);
  });
});

describe('an empty or one-point line', () => {
  it('has no Move controls to press (Turn is disabled the same way)', () => {
    const h = html([]);
    for (const d of ['Up', 'Down', 'Left', 'Right']) expect(h).toMatch(new RegExp(`<button[^>]*disabled=""[^>]*>${d}</button>`));
  });
});

describe('redrawing', () => {
  const floor = (props: object) => renderToStaticMarkup(<Floor drawing={drawing} line={[[10, 10], [60, 10]]} onTap={noop} {...props} />);
  it('shows the old line faintly and labels the new line’s start', () => {
    const h = floor({ ghost: [[10, 80], [60, 80]], startLabel: true });
    expect(h).toContain('>Start<');
    expect(h).toContain('opacity="0.35"');
    expect(floor({})).not.toContain('>Start<');
  });
  it('says where climbs start', () => {
    expect(REDRAW_HELP).toBe('Climbs run from the first point you tap.');
  });
});

describe('the screen', () => {
  const wall = (over: Partial<AdminWall>): AdminWall => ({ id: 'wv1', name: 'Slab', label: null, shown: 'Slab', order: 0, retiredAt: null, everSet: false, climbsUp: 0, setDate: null, pending: false, madeHere: true, editable: true, rotationWeeks: null, stretchSize: 4, ...over });
  const render = (w: AdminWall) => {
    const qc = new QueryClient();
    qc.setQueryData(KEYS.gym('sst'), { slug: 'sst', name: 'SST', role: 'admin', runByVekt: true, staleWeeks: 8, walls: [], colors: [], staff: [] });
    qc.setQueryData(ADMIN_KEYS.walls('sst'), { runByVekt: true, walls: [w] });
    qc.setQueryData(ADMIN_KEYS.drawing('sst'), { ...drawing, walls: [{ id: 'wv1', shown: 'Slab', polyline: [[0, 0], [100, 0], [100, 6], [0, 6], [0, 0]], retired: false }] });
    return renderToStaticMarkup(<QueryClientProvider client={qc}><WallLineScreen /></QueryClientProvider>);
  };

  it('shows the editor for a wall added in VEKT', () => {
    expect(render(wall({}))).toContain('Redraw');
  });

  it('shows the note, and no editor, for a seeded wall', () => {
    const h = render(wall({ madeHere: false, editable: false }));
    expect(h).toContain('This wall’s shape comes from the gym map. Ask VEKT to change it.');
    expect(h).not.toContain('Redraw');
  });

  it('keeps the walls list facts as they were', () => {
    expect(wallFacts(wall({}), 'sst')).toContain('added in VEKT');
  });
});
