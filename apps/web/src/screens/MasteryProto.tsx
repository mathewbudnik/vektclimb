// Interactive Mastery Helix prototype gate (/mastery-proto):
// Styled to match VEKT's real Map, Divisions, and Profile screens (clean rounded pills, typographic hierarchy).
import { useState } from 'react';
import { Frame } from '../design/Frame';
import { MasteryHelix } from '../profile/helix/MasteryHelix';
import { HELIX_FIXTURES, type FixtureKey } from '../profile/helix/fixtures';

function initialFixture(): FixtureKey {
  if (typeof window === 'undefined') return 'slab';
  const param = new URLSearchParams(window.location.search).get('fixture');
  if (param && param in HELIX_FIXTURES) return param as FixtureKey;
  return 'slab';
}

const SAMPLE_HISTORY = [
  { wall: 'Arch', tier: 'Prime', xp: 240, date: '24 Nov' },
  { wall: 'Portside', tier: 'Prime', xp: 180, date: '19 Nov' },
  { wall: 'Starboard', tier: 'Select', xp: 140, date: '12 Nov' },
];

export function MasteryProtoScreen() {
  const [fixtureKey, setFixtureKey] = useState<FixtureKey>(initialFixture);
  const fixture = HELIX_FIXTURES[fixtureKey];

  return (
    <Frame title="You">
      <div className="flex min-w-0 max-w-full flex-col gap-5 overflow-x-hidden px-4 py-4 lg:px-8 lg:py-8">
        {/* Clean Map-style wrapped pill strip across all 7 climber archetypes */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Choose climber fixture">
          {(Object.keys(HELIX_FIXTURES) as FixtureKey[]).map((key) => {
            const active = fixtureKey === key;
            return (
              <button
                key={key}
                type="button"
                data-fixture={key}
                aria-pressed={active}
                onClick={() => setFixtureKey(key)}
                className={`vekt-press min-h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap ${
                  active ? 'bg-fg text-bg' : 'border border-hair-strong bg-bg text-fg'
                }`}
              >
                {HELIX_FIXTURES[key].label}
              </button>
            );
          })}
        </div>

        <div className="grid min-w-0 gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="flex min-w-0 flex-col gap-3 lg:col-span-4">
            <div>
              <p className="text-[28px] leading-[1.1] font-semibold">{fixture.climber}</p>
              <p className="mt-2 flex items-baseline gap-2.5 text-[16px]">
                <span className="rounded-sm border border-hair-strong px-2 font-semibold tabular-nums">{fixture.grade}</span>
                {fixture.hardest && <span className="text-fg-muted">Hardest {fixture.hardest}</span>}
              </p>
              <p className="mt-2 text-[15px] leading-[1.4] text-fg-muted">
                Momentum Silver Street · Terrain, Holds, and Movement across 30 climbing styles.
              </p>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-8">
            <MasteryHelix key={fixtureKey} mastery={fixture.data} />
          </div>
        </div>

        <section className="flex flex-col gap-2 border-t border-hair-strong pt-3">
          <h2 className="text-[17px] font-semibold">Recent banked sets</h2>
          <ul>
            {SAMPLE_HISTORY.map((h) => (
              <li key={h.wall} className="flex min-h-11 items-center gap-3 border-t border-hair py-1 text-[15px]">
                <span>
                  {h.wall}, {h.tier}
                </span>
                <span className="ml-auto font-semibold tabular-nums">{h.xp} XP</span>
                <span className="text-fg-muted tabular-nums">{h.date}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Frame>
  );
}
