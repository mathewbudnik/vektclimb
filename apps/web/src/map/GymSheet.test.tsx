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

const render = (areaId: string | null, view: 'crew' | 'individual', cm: CrewMapDTO | undefined = crewMap, gymPage = false, spray = false) =>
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
        onGymPage={gymPage ? () => {} : undefined}
        spray={spray ? <p data-spray-node>Spray row</p> : undefined}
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

describe('GymSheet counts and the filter', () => {
  const wall = (id: string, name: string, regionId: string | null) => ({ id, name, regionId, setStatus: 'turf' }) as never;
  const climb = (id: string, wallId: string, isFeature = false) => ({ id, wallId, isFeature, grade: 'V3', holdColor: '#ff0000', holdColor2: null }) as never;
  const walls = [wall('w1', 'Hummingbird 1', 'r1'), wall('w2', 'Cave', null), wall('w3', 'Slab', null)];
  // w1 has 4 shown (2 sent), w2 has 1 shown, w3 none; a feature on w1 is not counted.
  const shown = [climb('a', 'w1'), climb('b', 'w1'), climb('c', 'w1'), climb('d', 'w1'), climb('f', 'w1', true), climb('e', 'w2')];
  const html = (extra: Record<string, unknown>) =>
    renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <GymSheet
          gymName="Momentum"
          territory={null}
          sides={{}}
          viewer={{ userId: 'me', crewUserIds: new Set(['me']), sideId: null, crewed: false }}
          walls={walls}
          layerFor={() => undefined}
          perSend={100}
          areaId={null}
          onArea={() => {}}
          onWall={() => {}}
          onClose={() => {}}
          game={false}
          {...extra}
        />
      </QueryClientProvider>,
    );
  const row = (h: string, id: string) => h.split(`data-area-wall="${id}"`)[1]!.split('</li>')[0]!.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  it('signed in: each wall ends with done/total and the header reads "X of Y topped"', () => {
    const h = html({ shownClimbs: shown, sent: new Set(['a', 'c', 'e']), filtered: false });
    expect(row(h, 'w1')).toContain('2/4');
    expect(row(h, 'w2')).toContain('1/1');
    expect(h.replace(/<[^>]+>/g, ' ')).toContain('3 of 5 topped');
  });

  it('signed out: "14 climbs" on the row and "Y climbs" in the header', () => {
    const h = html({ shownClimbs: shown, sent: undefined, filtered: false });
    expect(row(h, 'w1')).toContain('4 climbs');
    expect(row(h, 'w2')).toContain('1 climb');
    expect(row(h, 'w2')).not.toContain('1 climbs');
    expect(h).toContain('data-gym-count');
    expect(h.replace(/<[^>]+>/g, ' ')).toContain('5 climbs');
    expect(h).not.toContain('topped');
  });

  it('filtered: a wall with nothing shown is listed last, dimmed, with "None match"', () => {
    const h = html({ shownClimbs: shown, sent: new Set(), filtered: true });
    expect(row(h, 'w3')).toContain('None match');
    expect(h.indexOf('data-area-wall="w3"')).toBeGreaterThan(h.indexOf('data-area-wall="w2"'));
    const reordered = html({ shownClimbs: [climb('x', 'w3')], sent: new Set(), filtered: true });
    expect(reordered.indexOf('data-area-wall="w3"')).toBeLessThan(reordered.indexOf('data-area-wall="w1"'));
    expect(reordered.match(/data-none-match/g)).toHaveLength(2);
    expect(row(reordered, 'w1')).toContain('None match');
  });

  it('not filtered: an empty wall reads 0 climbs, not "None match"', () => {
    const h = html({ shownClimbs: shown, sent: undefined, filtered: false });
    expect(row(h, 'w3')).not.toContain('None match');
  });

  it('Unsent only: counts read progress climbs (the filter without Unsent), so they never read as nothing topped', () => {
    // Unsent shows only b and d on w1; progress has all four, a and c sent.
    const h = html({ shownClimbs: [climb('b', 'w1'), climb('d', 'w1')], progressClimbs: [climb('a', 'w1'), climb('b', 'w1'), climb('c', 'w1'), climb('d', 'w1')], sent: new Set(['a', 'c']), signedIn: true, filtered: true });
    expect(row(h, 'w1')).toContain('2/4');
    expect(h.replace(/<[^>]+>/g, ' ')).toContain('2 of 4 topped');
  });

  it('Unsent only: a wall with nothing unsent shown still reads None match, and the header "No climbs match" waits on the shown list', () => {
    const h = html({ shownClimbs: [climb('b', 'w1')], progressClimbs: [climb('a', 'w1'), climb('b', 'w1'), climb('e', 'w2')], sent: new Set(['a', 'e']), signedIn: true, filtered: true });
    expect(row(h, 'w2')).toContain('None match');
    const none = html({ shownClimbs: [], progressClimbs: [climb('a', 'w1')], sent: new Set(['a']), signedIn: true, filtered: true, onClearFilter: () => {} });
    expect(none.replace(/<[^>]+>/g, ' ')).toContain('No climbs match your filters');
  });

  it('game words stay out of the new copy with the game off', () => {
    const h = html({ shownClimbs: shown, sent: new Set(['a']), filtered: true }).replace(/<[^>]+>/g, ' ');
    expect(h).not.toMatch(/\b(XP|territory|tier|holder)\b/i);
  });

  it('signed in with the sent list still loading: no count shows yet', () => {
    const h = html({ shownClimbs: shown, sent: undefined, signedIn: true, filtered: false });
    expect(h).not.toContain('data-wall-count');
    expect(h).not.toContain('data-gym-count');
    expect(h).not.toContain('climbs</');
  });

  it('a filter that matches nothing: the header says so with a Clear filters button; rows read None match', () => {
    const h = html({ shownClimbs: [], sent: new Set(), signedIn: true, filtered: true, onClearFilter: () => {} });
    expect(h.replace(/<[^>]+>/g, ' ')).toContain('No climbs match your filters');
    expect(h).toContain('data-clear-filters');
    expect(h).not.toContain('0 of 0 topped');
    expect(h.match(/data-none-match/g)).toHaveLength(3); // the three walls; the header has its own message
  });

  it('game on: section rows (crew map and territory) end with the sum over their walls; an emptied section is dimmed and last', () => {
    const secWalls = [wall('w1', 'Hummingbird 1', 'r1'), wall('w2', 'Hummingbird 2', 'r1'), wall('w9', 'Cave', 'r2')];
    const secShown = [climb('a', 'w1'), climb('b', 'w1'), climb('c', 'w2')];
    const terr = { ...territory, areas: [{ regionId: 'r2', name: 'Cave', holder: null, counts: {}, open: 1, ranked: [] }, ...territory.areas] } as unknown as Territory;
    const cm = { ...crewMap, sections: [{ ...crewMap.sections[0]!, regionId: 'r2', name: 'Cave' }, ...crewMap.sections] } as CrewMapDTO;
    const gameHtml = (view: 'crew' | 'individual', extra: Record<string, unknown>) =>
      renderToStaticMarkup(
        <QueryClientProvider client={new QueryClient()}>
          <GymSheet gymName="Momentum" territory={terr} sides={sides} viewer={viewer} walls={secWalls} layerFor={() => undefined} perSend={100} areaId={null} onArea={() => {}} onWall={() => {}} onClose={() => {}} view={view} crewMap={cm} shownClimbs={secShown} {...extra} />
        </QueryClientProvider>,
      );
    const areaRow = (h: string, id: string) => h.split(`data-area-row="${id}"`)[1]!.split('</li>')[0]!.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    for (const view of ['crew', 'individual'] as const) {
      const h = gameHtml(view, { sent: new Set(['a']), signedIn: true, filtered: true });
      expect(areaRow(h, 'r1')).toContain('1/3');
      expect(areaRow(h, 'r2')).toContain('None match');
      expect(h.indexOf('data-area-row="r2"')).toBeGreaterThan(h.indexOf('data-area-row="r1"'));
      const out = gameHtml(view, { sent: undefined, filtered: false });
      expect(areaRow(out, 'r1')).toContain('3 climbs');
    }
  });

  it('game on: the gym header also reads the count, and the wall rows in an area carry done/total', () => {
    const gameHtml = (areaId: string | null) =>
      renderToStaticMarkup(
        <QueryClientProvider client={new QueryClient()}>
          <GymSheet
            gymName="Momentum"
            territory={territory}
            sides={sides}
            viewer={viewer}
            walls={walls}
            layerFor={() => undefined}
            perSend={100}
            areaId={areaId}
            onArea={() => {}}
            onWall={() => {}}
            onClose={() => {}}
            view="individual"
            shownClimbs={shown}
            sent={new Set(['a'])}
            filtered
          />
        </QueryClientProvider>,
      );
    expect(plain(gameHtml(null))).toContain('1 of 5 topped');
    expect(row(gameHtml('r1'), 'w1')).toContain('1/4');
  });
});

describe('GymSheet gym page link', () => {
  it('shows in the Crew Map and the plain header when onGymPage is passed, and not otherwise', () => {
    expect(render(null, 'crew', crewMap, true)).toContain('data-gym-page');
    expect(render(null, 'individual', crewMap, true)).toContain('data-gym-page');
    expect(plain(render(null, 'individual', crewMap, true))).toContain('Gym page');
    expect(render(null, 'crew')).not.toContain('data-gym-page');
    expect(render(null, 'individual')).not.toContain('data-gym-page');
  });
});

describe('GymSheet spray row', () => {
  it('renders the spray node in both header branches when passed, and not when absent', () => {
    expect(render(null, 'crew', crewMap, true, true)).toContain('data-spray-node');
    expect(render(null, 'individual', crewMap, true, true)).toContain('data-spray-node');
    expect(render(null, 'crew')).not.toContain('data-spray-node');
    expect(render(null, 'individual')).not.toContain('data-spray-node');
  });
});
