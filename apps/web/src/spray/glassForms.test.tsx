// The spray forms inside glass sheets with the switch on: a new problem's details (rows that open a check list, not a wall
// of style pills), its I sent it switch, and the add-a-spray-wall form. The same forms off are ProblemSetter.test.tsx and
// AddSprayWallSheet.test.tsx.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const noop = () => {};
vi.mock('../map/mapFirst', async (orig) => ({ ...(await orig<typeof import('../map/mapFirst')>()), mapFirstOn: () => true }));
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ navigate: noop, history: { back: noop } }), useParams: () => ({}), useBlocker: () => {} }));

const { DetailsStep, CheckStep } = await import('./ProblemSetter');
const { initForm } = await import('./problemForm');
const { WallForm } = await import('./AddSprayWallSheet');

const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const row = (h: string, data: string) => h.match(new RegExp(`<button[^>]*data-row="${data}"[^>]*>.*?</button>`))?.[0] ?? '';

describe('a new problem’s details in glass', () => {
  const view = (form = initForm(null)) => renderToStaticMarkup(<DetailsStep form={form} dispatch={noop} angleDeg={30} issue={null} presets={[{ id: 'g1', label: 'Red feet' }]} />);
  it('keeps every field and the step, with the grade on the phone’s own picker (still [data-grade])', () => {
    const h = view();
    expect(h).toContain('data-details');
    expect(h).toContain('data-step="details"');
    expect(text(h)).toContain('30° wall');
    const grade = h.match(/<select[^>]*data-grade=""[^>]*>.*?<\/select>/)?.[0] ?? '';
    expect(grade.match(/<option/g)).toHaveLength(19);
    expect(text(h)).toContain('Description');
    expect(h).toContain('data-next');
  });
  it('has the foot rule and the styles as rows that say what is picked, closed until tapped (no pill wall)', () => {
    const h = view({ ...initForm(null), tags: ['holds-crimp', 'movement-dyno'] });
    expect(text(row(h, 'foot-rule'))).toBe(' Foot rule Marked feet only ');
    expect(text(row(h, 'style'))).toBe(' Style Crimp, Dyno ');
    expect(h).not.toContain('data-style=');
    expect(h).not.toContain('type="radio"');
  });
  it('says None for no styles', () => {
    expect(text(row(view(), 'style'))).toBe(' Style None ');
  });
});

describe('the check step in glass', () => {
  const summary = { name: 'Quiet Otter', grade: 3, rule: 'Marked feet only', roles: 'Start: 2 holds', tags: [], angleDeg: 30 };
  it('has I sent it as the one glass switch', () => {
    const h = renderToStaticMarkup(<CheckStep kind="new" busy={false} summary={summary} sentIt onSentIt={noop} onDraft={noop} onPublish={noop} onChanges={noop} onBack={noop}><i /></CheckStep>);
    expect(h).toMatch(/data-row="sent-it".*?role="switch" aria-checked="true"/);
    expect(h).not.toContain('data-sent-it');
  });
});

describe('the add-a-spray-wall form in glass', () => {
  const form = (over: Partial<Parameters<typeof WallForm>[0]> = {}) =>
    renderToStaticMarkup(<WallForm edit={false} name="" angle="40" symmetric={false} angleLocked={false} busy={false} error="" onName={noop} onAngle={noop} onSymmetric={noop} onSubmit={noop} {...over} />);
  it('has the glass fields, the mirrored switch and one filled Add wall', () => {
    const h = form({ name: 'Board' });
    expect(text(h)).toContain('Name');
    expect(text(h)).toContain('Angle');
    expect(h).toMatch(/data-row="mirrored".*?role="switch" aria-checked="false"/);
    expect(h).toMatch(/<button type="submit"[^>]*data-control="save-wall"[^>]*>Add wall<\/button>/);
  });
  it('can not add a wall with no name, and says Save when editing', () => {
    expect(form()).toMatch(/<button type="submit"[^>]*disabled=""[^>]*>Add wall</);
    expect(form({ edit: true, name: 'Board' })).toMatch(/>Save<\/button>/);
  });
});

describe('the keyboard hold picker in glass', () => {
  it('is the kit’s select row (still [data-hold-picker]) and the roles as glass capsules, off until a hold is chosen', async () => {
    const { HoldPicker } = await import('./HoldPicker');
    const { initPick } = await import('./problemPick');
    const none = renderToStaticMarkup(<HoldPicker order={['h1', 'h2']} state={initPick()} dispatch={noop} />);
    expect(none).toMatch(/<label data-row="hold-picker"[^>]*>.*?<select aria-label="Choose a hold" data-hold-picker=""/s);
    expect(none).toContain('Hold 2, not used');
    expect(none.match(/<button type="button" disabled=""[^>]*class="vekt-glass/g)).toHaveLength(5);
    const chosen = renderToStaticMarkup(<HoldPicker order={['h1', 'h2']} state={{ ...initPick(), chosen: 'h1', roles: new Map([['h1', 'start']]) }} dispatch={noop} />);
    expect(chosen).toMatch(/aria-pressed="true"[^>]*style="background:var\(--fg\);color:var\(--bg\)">Start</);
    expect(chosen).not.toContain('disabled=""');
  });
});
