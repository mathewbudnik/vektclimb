// Stills of the setter forms and sheets in glass (setter-b, 2026-12-14): /lab/preview/setter-b?s=<name>. The sheets are
// the real components; the ones a screen outside this pass opens (entry, tags, bulk edit, delete, live set) render here
// on their own. Their data comes from the capture script's mocked /api/setter (docs/prototypes/glass-2026-12-14/scripts).
//   s=kit      the field kit (setter/fields.tsx): wells, captions, segmented, summary row + check list, chips, switch,
//              check circles, steppers and buttons
//   s=entry    the finish sheet for one climb (&c=<climb id>)
//   s=tags     tagging many climbs at once
//   s=swap     swapping a climb's grade or colour with another of the day (&c=<climb id>&d=<date>)
//   s=change   changing a climb's colour and grade together (&c=<climb id>&d=<date>)
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSetterClimb } from '../../setter/api';
import { gymTagsOptions } from '../../setter/apiTags';
import { EntrySheet } from '../../setter/EntrySheet';
import { Btn, CheckBox, CheckRow, Choice, Field, Scale, StepButton, ViewSwitch, caption, chip, input, rows, select, switchInput } from '../../setter/fields';
import { ChangePairSheet } from '../../setter/swaps/ChangePairSheet';
import { SwapSheet } from '../../setter/swaps/SwapSheet';
import { TagSheet } from '../../setter/TagSheet';

const param = (k: string) => new URLSearchParams(window.location.search).get(k);
const COLOURS = [
  { value: 'co-yel', label: 'Yellow', hex: '#F2D13A' },
  { value: 'co-grn', label: 'Green', hex: '#3DB46D' },
  { value: 'co-org', label: 'Orange', hex: '#FD9827' },
  { value: 'co-blu', label: 'Blue', hex: '#3B7CF0' },
  { value: 'co-red', label: 'Red', hex: '#E5484D' },
  { value: 'co-tie', label: 'Tie-dye', hex: '#2CB5A8', hex2: '#F25AA7' },
];

function Kit() {
  const [kind, setKind] = useState('strip');
  const [colour, setColour] = useState('co-org');
  const [risk, setRisk] = useState(1);
  const [view, setView] = useState<'map' | 'list'>('list');
  const [picked, setPicked] = useState<string[]>(['Crimp']);
  const [slow, setSlow] = useState(true);
  const [count, setCount] = useState(8);
  return (
    <div className="flex flex-col gap-5 px-5 pt-[max(20px,env(safe-area-inset-top))] pb-10">
      <h1 className="type-title">New task</h1>
      <Field label="Task">
        <input className={input} placeholder="What needs doing" defaultValue="Strip Zone 17 before the crew arrives" />
      </Field>
      <Field label="Wall">
        <select className={select} defaultValue="z17">
          <option value="z17">Zone 17</option>
          <option value="arch">Arch</option>
        </select>
      </Field>
      <Choice label="Kind" value={kind} options={[{ value: 'strip', label: 'Strip' }, { value: 'wash', label: 'Wash' }, { value: 'inspect', label: 'Inspect' }, { value: 'other', label: 'Other' }]} onChange={setKind} />
      <Choice label="Colour" value={colour} options={COLOURS} onChange={setColour} />
      <Scale label="Risk" value={risk} onChange={setRisk} />
      <ViewSwitch label="View" value={view} options={[{ value: 'map', label: 'Map' }, { value: 'list', label: 'List' }]} onChange={setView} />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter">
        {['All', 'Mine', 'Strip', 'Wash'].map((t, i) => (
          <button key={t} type="button" className={chip} aria-pressed={i === 1}>
            {t}
          </button>
        ))}
      </div>
      <label className="flex min-h-11 items-center justify-between gap-3 text-[16px]">
        Slow wall: no rotation
        <input type="checkbox" role="switch" className={switchInput} checked={slow} onChange={(e) => setSlow(e.target.checked)} />
      </label>
      <div className={rows}>
        {['Crimp', 'Sloper', 'Heel hook'].map((t) => (
          <CheckRow key={t} checked={picked.includes(t)} onTap={() => setPicked(picked.includes(t) ? picked.filter((x) => x !== t) : [...picked, t])}>
            {t}
          </CheckRow>
        ))}
      </div>
      <label className="flex min-h-11 items-center gap-3 text-[16px]">
        <span className="flex-1">Dana Ruiz</span>
        <CheckBox defaultChecked />
      </label>
      <div className="flex items-center gap-3">
        <StepButton dir="less" label="Fewer climbs" onClick={() => setCount(count - 1)} />
        <span className="type-number">{count}</span>
        <StepButton dir="more" label="More climbs" onClick={() => setCount(count + 1)} />
        <span className={caption}>climbs</span>
      </div>
      <div className="flex gap-2">
        <Btn>Cancel</Btn>
        <Btn kind="danger">Delete</Btn>
        <Btn kind="fill" className="flex-1">
          Save task
        </Btn>
      </div>
    </div>
  );
}

function Tags() {
  const tags = useQuery(gymTagsOptions('sst'));
  if (!tags.data) return null;
  return <TagSheet count={12} tags={tags.data} busy={false} onApply={() => undefined} onClose={() => undefined} />;
}

function Swap({ change }: { change: boolean }) {
  const climb = useSetterClimb(param('c') ?? '');
  const date = param('d') ?? '';
  if (!climb.data) return null;
  const Sheet = change ? ChangePairSheet : SwapSheet;
  return <Sheet slug="sst" date={date} climb={climb.data} onClose={() => undefined} onDone={() => undefined} />;
}

export default function SetterBPreview() {
  const s = param('s') ?? 'kit';
  return (
    <div data-setter-b-preview={s} className="fixed inset-0 overflow-y-auto bg-[#121214] text-[#F2F2F3]">
      {s === 'kit' && <Kit />}
      {s === 'entry' && <EntrySheet slug="sst" climbId={param('c') ?? ''} onClose={() => undefined} />}
      {s === 'tags' && <Tags />}
      {(s === 'swap' || s === 'change') && <Swap change={s === 'change'} />}
    </div>
  );
}
