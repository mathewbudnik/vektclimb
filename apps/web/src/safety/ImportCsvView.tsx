// K24: what Settings shows for "Import past climbs (CSV)". Pure view; the state lives in ImportCsv (screens/Settings.tsx).
import type { ChangeEventHandler, Ref } from 'react';
import type { ImportList, ImportPreview } from '@vekt/shared';
import { importRowLabel, importRowProblem, previewLine } from './importCopy';

export type ImportPhase =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'preview'; preview: ImportPreview }
  | { kind: 'adding'; preview: ImportPreview }
  | { kind: 'done'; added: number }
  | { kind: 'error'; line: string };

export type ImportCsvViewProps = {
  phase: ImportPhase;
  imports: ImportList['imports'];
  /** The import whose Remove is waiting on "Remove" or "Keep". */
  confirmId: string | null;
  removing: boolean;
  removeError: string;
  inputRef: Ref<HTMLInputElement>;
  onFile: ChangeEventHandler<HTMLInputElement>;
  onPick: () => void;
  onAdd: () => void;
  onCancel: () => void;
  onAskRemove: (id: string) => void;
  onRemove: (id: string) => void;
  onKeep: () => void;
};

const action = 'vekt-press inline-flex min-h-11 items-center self-start text-[15px] font-medium text-yours disabled:opacity-50';
const body = 'text-[15px] leading-[1.4]';

function PreviewBlock({ preview, adding, onAdd, onCancel }: { preview: ImportPreview; adding: boolean; onAdd: () => void; onCancel: () => void }) {
  const hasProblems = preview.errorCount > 0;
  return (
    <div data-import-preview className="flex flex-col gap-1">
      <p className="text-[15px] font-medium leading-[1.4]">{previewLine(preview)}</p>
      {hasProblems ? (
        <>
          <ul className="flex flex-col gap-0.5">
            {preview.errors.map((e) => (
              <li key={`${e.line}-${e.column ?? ''}`} className={`${body} break-words`}>
                {importRowProblem(e)}
              </li>
            ))}
          </ul>
          {preview.errorCount > preview.errors.length ? (
            <p className={`${body} text-fg-muted`}>And {(preview.errorCount - preview.errors.length).toLocaleString('en-US')} more.</p>
          ) : null}
          <p className={body}>Fix these rows and choose the file again.</p>
        </>
      ) : preview.toAdd === 0 ? (
        <p className={body}>Every climb in this file is already imported.</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-4">
        {!hasProblems && preview.toAdd > 0 ? (
          <button type="button" disabled={adding} onClick={onAdd} className={action}>
            {adding ? 'Adding' : `Add ${preview.toAdd.toLocaleString('en-US')} ${preview.toAdd === 1 ? 'climb' : 'climbs'}`}
          </button>
        ) : null}
        <button type="button" disabled={adding} onClick={onCancel} className={action}>
          {hasProblems ? 'Close' : 'Cancel'}
        </button>
      </div>
    </div>
  );
}

function ImportRow({ item, confirming, removing, onAskRemove, onRemove, onKeep }: {
  item: ImportList['imports'][number]; confirming: boolean; removing: boolean;
  onAskRemove: (id: string) => void; onRemove: (id: string) => void; onKeep: () => void;
}) {
  return (
    <li data-import-row className="flex flex-col border-t border-hair first:border-t-0">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span className={`${body} tabular-nums`}>{importRowLabel(item.at, item.added)}</span>
        {confirming ? null : (
          <button type="button" onClick={() => onAskRemove(item.id)} className={`${action} self-center`}>
            Remove
          </button>
        )}
      </div>
      {confirming ? (
        <div className="flex flex-col pb-1">
          <p className={body}>Remove these {item.added.toLocaleString('en-US')} {item.added === 1 ? 'climb' : 'climbs'} from your pyramid?</p>
          <div className="flex flex-wrap items-center gap-x-4">
            <button type="button" disabled={removing} onClick={() => onRemove(item.id)} className={action}>
              Remove
            </button>
            <button type="button" disabled={removing} onClick={onKeep} className={action}>
              Keep
            </button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

export function ImportCsvView(p: ImportCsvViewProps) {
  const busy = p.phase.kind === 'checking' || p.phase.kind === 'adding';
  return (
    <div data-import className="flex flex-col gap-1">
      <p className={body}>
        Add climbs you logged somewhere else. Use our template: date, grade (V0 to V17), and optionally send or flash, stars from 1 to 5, and a note.
        Imported climbs count in your pyramid but not in the game.
      </p>
      <a href="/vekt-logbook-template.csv" download className={action}>
        Download the template
      </a>
      <input ref={p.inputRef} type="file" accept=".csv,text/csv" tabIndex={-1} aria-hidden="true" className="hidden" onChange={p.onFile} />
      <button type="button" disabled={busy} onClick={p.onPick} className={action}>
        Import past climbs (CSV)
      </button>
      <div role="status" className="flex flex-col gap-1 empty:hidden">
        {p.phase.kind === 'checking' ? <p className={body}>Checking your file.</p> : null}
        {p.phase.kind === 'done' ? (
          <p className="text-[15px] font-medium">
            Added {p.phase.added.toLocaleString('en-US')} {p.phase.added === 1 ? 'climb' : 'climbs'}.
          </p>
        ) : null}
        {p.phase.kind === 'error' ? <p role="alert" className="text-[15px] font-medium">{p.phase.line}</p> : null}
      </div>
      {p.phase.kind === 'preview' || p.phase.kind === 'adding' ? (
        <PreviewBlock preview={p.phase.preview} adding={p.phase.kind === 'adding'} onAdd={p.onAdd} onCancel={p.onCancel} />
      ) : null}
      {p.imports.length > 0 ? (
        <ul data-import-list className="flex flex-col">
          {p.imports.map((item) => (
            <ImportRow key={item.id} item={item} confirming={p.confirmId === item.id} removing={p.removing} onAskRemove={p.onAskRemove} onRemove={p.onRemove} onKeep={p.onKeep} />
          ))}
        </ul>
      ) : null}
      {p.removeError ? <p role="alert" className="text-[15px] font-medium">{p.removeError}</p> : null}
    </div>
  );
}
