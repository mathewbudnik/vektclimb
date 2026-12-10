import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { CrewMapDTO, Territory } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GymSheet } from './GymSheet';

const sides = { cA: { name: 'Granite', crew: true, ink: 'orange' as const }, cMine: { name: 'Low Tide', crew: true, ink: null } };
const territory: Territory = {
  gym: { holder: 'cA', counts: { cA: 3 }, endsAt: Date.UTC(2026, 11, 1) },
  areas: [{ regionId: 'r1', name: 'Hummingbird', holder: 'cA', counts: { cA: 2 }, open: 1, ranked: ['cA', 'cMine'] }],
} as unknown as Territory;
const crewMap: CrewMapDTO = {
  sections: [
    {
      regionId: 'r1',
      name: 'Hummingbird',
      holder: 'cA',
      contested: true,
      challenger: 'cMine',
      standings: [
        { side: 'cA', raw: 400, repeat: 0, adjusted: 200, held: 2 },
        { side: 'cMine', raw: 300, repeat: 0, adjusted: 150, held: 1 },
      ],
      contributions: [{ userId: 'me', side: 'cMine', displayName: 'Mat', points: 340 }],
    },
  ],
  gym: { holder: 'cA', counts: { cA: 2 }, endsAt: Date.UTC(2026, 11, 1) },
};
const viewer = { userId: 'me', crewUserIds: new Set(['me']), sideId: 'cMine', crewed: true };

const render = (areaId: string | null, view: 'crew' | 'individual', cm: CrewMapDTO | undefined = crewMap) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <GymSheet
        gymName="Momentum"
        territory={territory}
        sides={sides}
        viewer={viewer}
        walls={[]}
        layerFor={() => undefined}
        perSend={100}
        areaId={areaId}
        onArea={() => {}}
        onWall={() => {}}
        onClose={() => {}}
        view={view}
        crewMap={cm}
      />
    </QueryClientProvider>,
  );
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

describe('GymSheet words', () => {
  it('no rendered GymSheet string calls an area a zone', () => {
    for (const view of ['crew', 'individual'] as const) {
      for (const areaId of [null, 'r1']) {
        const html = render(areaId, view);
        expect(plain(html)).not.toMatch(/\bzones? (?!\d)/i);
        expect(html).not.toMatch(/aria-label="[^"]*\bzones?\b/i);
      }
    }
  });

  it('the Crew Map wall sheet shows standings and what your crew added, and omits the podium (no per-climber podium feed yet)', () => {
    const html = plain(render('r1', 'crew'));
    expect(html).toContain('Hummingbird, 0 pieces');
    expect(html).toContain('Granite');
    expect(html).toContain('What your crew added this set');
    expect(html).toContain('You');
    expect(html).toContain('340');
    expect(html).not.toContain('Section podium');
    expect(html).not.toContain('Pays Monday');
  });

  it('the Individual Map area sheet has no crew blocks', () => {
    const html = plain(render('r1', 'individual'));
    expect(html).not.toContain('What your crew added this set');
    expect(html).not.toContain('data-area-podium');
    expect(html).not.toContain('Pays Monday');
    expect(html).not.toContain('Send here this week to collect');
  });

  it("a rival crew's standing row uses its crew ink, not vermilion", () => {
    const html = render('r1', 'crew');
    const row = /<li[^>]*data-standing-row="cA"[^>]*>/.exec(html)![0];
    expect(row).toContain('data-ink="#FF6C2F"'); // Granite's orange
    expect(row.toLowerCase()).not.toContain('vermilion');
    expect(row).not.toContain('F15060');
    expect(/<li[^>]*data-standing-row="cMine"[^>]*>/.exec(html)![0]).toContain('data-ink="#6F00FF"');
  });

  it('the Crew Map gym sheet shows the crew header, the gym holder this month and a row per section, with no tier wording', () => {
    const html = plain(render(null, 'crew'));
    expect(html).toContain('Granite holds 1 of 1 walls');
    expect(html).toContain('Granite holds the gym in December'.replace('December', new Intl.DateTimeFormat('en-GB', { month: 'long' }).format(Date.UTC(2026, 11, 1) - 1)));
    expect(html).toContain('Hummingbird');
    expect(html).toContain('Contested');
    expect(html).not.toMatch(/\b(Base|Core|Prime|Apex|CORE|tier)\b/);
  });

  it('the Individual gym sheet reads the one territory, with no tier wording', () => {
    const html = plain(render(null, 'individual'));
    expect(html).not.toMatch(/\b(Base|Core|Prime|Apex|CORE|tier|band)\b/);
    expect(html).toContain('2 of 3 pieces held, 1 open.');
    expect(html).not.toContain('holds');
  });
});

describe('GymSheet with the game off', () => {
  const html = renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <GymSheet
        gymName="Momentum"
        territory={null}
        sides={{}}
        viewer={{ userId: 'me', crewUserIds: new Set(['me']), sideId: null, crewed: false }}
        walls={[
          { id: 'w1', name: 'Hummingbird 1', regionId: 'r1' },
          { id: 'w2', name: 'Cave', regionId: null },
        ] as never}
        bounties={[]}
        layerFor={() => undefined}
        perSend={100}
        areaId={null}
        onArea={() => {}}
        onWall={() => {}}
        onClose={() => {}}
        game={false}
      />
    </QueryClientProvider>,
  );
  it('lists every wall without a holder or an area row', () => {
    expect(html).toContain('data-area-wall="w1"');
    expect(html).toContain('data-area-wall="w2"');
    expect(html).toContain('Hummingbird 1');
    expect(html).not.toContain('data-holder');
    expect(html).not.toContain('data-area-row');
    expect(html).not.toContain('data-bounties-row');
    expect(html).not.toContain('data-month');
  });

  it('ignores firstDay: the wall list stays', () => {
    const w = [{ id: 'w1', name: 'Hummingbird 1', regionId: 'r1' }, { id: 'w2', name: 'Cave', regionId: null }] as never;
    const out = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <GymSheet gymName="Momentum" territory={null} sides={{}} viewer={{ userId: 'me', crewUserIds: new Set(['me']), sideId: null, crewed: false }} walls={w} layerFor={() => undefined} perSend={100} areaId={null} onArea={() => {}} onWall={() => {}} game={false} firstDay={{ month: 'December', fresh: [{ wall: (w as { id: string }[])[0], n: 2 }] as never }} />
      </QueryClientProvider>,
    );
    expect(out).toContain('data-area-wall="w2"');
    expect(out).not.toContain('New this week');
  });
});
