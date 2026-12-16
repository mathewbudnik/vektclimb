// Preview for wave 2's climb stills: /lab/preview/climb2. The old safety bodies' hosts with the map-first switch on,
// so the stills show the glass report and block forms where those bodies used to draw: `?s=spray` the spray screens'
// glass sheet (spray/SpraySheet) with safety/ReportSheet in it, as ProblemMenu opens it; `?s=old` the old sheet
// (safety/PersonMenu's Sheet) with BlockStep, as screens not yet in glass open it. Needs ?mapfirst=1 (or the stored
// switch); the API is the capture script's.
import { ReportSheet } from '../../safety/ReportSheet';
import { BlockStep, Sheet } from '../../safety/PersonMenu';
import { SpraySheet } from '../../spray/SpraySheet';

const noop = () => {};

export default function Climb2Preview() {
  const s = new URLSearchParams(window.location.search).get('s');
  return (
    <div data-climb2-preview className="fixed inset-0 bg-[#121214] text-[#F2F2F3]">
      {s === 'old' ? (
        <Sheet title="Block Ana?" onClose={noop}>
          <BlockStep userId="u2" onBlocked={noop} onCancel={noop} />
        </Sheet>
      ) : (
        <SpraySheet detent="full" title="Report problem" onClose={noop}>
          <ReportSheet target={{ type: 'spray_problem', id: 'p1' }} onDone={noop} />
        </SpraySheet>
      )}
    </div>
  );
}
