// Dev-only preview of the Climber DNA block with the made-up climber from the Blender renders (helix-blender/data.py),
// so the drawing can be checked without signing in. ?state=forming|no_cap shows the other headings.
import type { Dna } from '@vekt/shared';
import { DnaView } from '../profile/dna/ClimberDna';
import { MADE_UP_DNA } from '../profile/dna/fixtures';

export function DnaSpikeScreen() {
  const state = new URLSearchParams(location.search).get('state');
  const dna: Dna =
    state === 'forming'
      ? { ...MADE_UP_DNA, state: 'forming', style: null, taggedSends: 4 }
      : state === 'no_cap'
        ? { state: 'no_cap', cap: null, taggedSends: 0, style: null, top: [], skills: [], links: [], halves: [] }
        : MADE_UP_DNA;
  return (
    <div className="absolute inset-0 overflow-y-auto">
      <div className="mx-auto flex max-w-[720px] flex-col gap-3 px-4 py-5">
        <p className="text-[13px] text-fg-muted">Dev preview: made-up climber from the Blender renders.</p>
        <DnaView dna={dna} />
      </div>
    </div>
  );
}
