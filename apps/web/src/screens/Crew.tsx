import { ditherFill } from '../design/patterns';
import { Frame } from '../design/Frame';
import { Lede, Stage } from './Stage';

const COLUMNS = ['CLIMBER', 'HELD', 'BANKED'] as const;
const EMPTY_ROWS = 5;

/** An unfilled roster sheet: ruled columns, hatched slots where names will go. */
function RosterSheet() {
  return (
    <div role="img" aria-label="Empty crew roster" className="w-full max-w-[760px]">
      <div className="vekt-mono grid grid-cols-[1fr_72px_72px] border-y border-fg text-[11px] tracking-[0.08em] lg:grid-cols-[1fr_120px_120px] lg:text-[12px]">
        {COLUMNS.map((c, i) => (
          <span key={c} className={`py-2 ${i > 0 ? 'border-l border-hair pl-3' : ''}`}>
            {c}
          </span>
        ))}
      </div>
      {Array.from({ length: EMPTY_ROWS }, (_, row) => (
        <div key={row} className="grid h-12 grid-cols-[1fr_72px_72px] border-b border-hair lg:h-16 lg:grid-cols-[1fr_120px_120px]">
          <svg className="h-full w-full" aria-hidden="true" preserveAspectRatio="none">
            <rect x="0" y="30%" width={`${78 - row * 11}%`} height="40%" fill={ditherFill('ink', 0.125)} />
          </svg>
          <span className="border-l border-hair" />
          <span className="border-l border-hair" />
        </div>
      ))}
    </div>
  );
}

export function CrewScreen() {
  return (
    <Frame title="CREW">
      <Stage figure={<RosterSheet />} caption="ROSTER // 0 CLIMBERS">
        <Lede>You’re not in a crew yet. Ask a crewmate for their invite code, then hold walls together.</Lede>
      </Stage>
    </Frame>
  );
}
