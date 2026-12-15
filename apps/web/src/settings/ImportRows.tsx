// Settings sheet, Your data: the CSV import (K24) as the sheet kit's rows. The state and the calls are the Settings
// page's (screens/Settings.tsx useImportCsv); the page keeps its own view (safety/ImportCsvView.tsx) with the switch off.
// The same words and data-* hooks as that view, so the two read the same.
import type { ImportList, ImportPreview } from '@vekt/shared';
import { GlassButton } from '../design/GlassButton';
import { SheetRow, SheetRows } from '../design/sheetKit';
import type { ImportCsvViewProps } from '../safety/ImportCsvView';
import { importRowLabel, importRowProblem, previewLine } from '../safety/importCopy';
import { GroupNote, LinkRow, PageText } from './rows';

/** A small glass action at the end of a row (as PrivacyPages' Unblock); `danger` is red, for one that takes climbs away. */
function RowAction({ children, danger = false, disabled, onTap }: { children: string; danger?: boolean; disabled?: boolean; onTap: () => void }) {
  return (
    <GlassButton shape="capsule" radius={17} disabled={disabled} onClick={onTap} className="h-[34px] shrink-0 px-4 text-[14px] font-semibold disabled:opacity-50">
      {/* On the label: glass.css sets the button's own colour. */}
      <span className={danger ? 'text-[#FF6961]' : undefined}>{children}</span>
    </GlassButton>
  );
}

function PreviewGroup({ preview, adding, onAdd, onCancel }: { preview: ImportPreview; adding: boolean; onAdd: () => void; onCancel: () => void }) {
  const hasProblems = preview.errorCount > 0;
  const n = preview.toAdd;
  return (
    <div data-import-preview>
      <SheetRows>
        <div className="flex flex-col gap-1 px-4 py-3 text-[15px] leading-[1.4]">
          <p className="font-medium">{previewLine(preview)}</p>
          {hasProblems ? (
            <>
              <ul className="flex flex-col gap-0.5 text-[#D9D8DE]">
                {preview.errors.map((e) => (
                  <li key={`${e.line}-${e.column ?? ''}`} className="break-words">
                    {importRowProblem(e)}
                  </li>
                ))}
              </ul>
              {preview.errorCount > preview.errors.length && <p className="text-[#9A99A2]">And {(preview.errorCount - preview.errors.length).toLocaleString('en-US')} more.</p>}
              <p>Fix these rows and choose the file again.</p>
            </>
          ) : n === 0 ? (
            <p>Every climb in this file is already imported.</p>
          ) : null}
        </div>
        {!hasProblems && n > 0 && <SheetRow title={adding ? 'Adding' : `Add ${n.toLocaleString('en-US')} ${n === 1 ? 'climb' : 'climbs'}`} chevron={false} onTap={adding ? undefined : onAdd} />}
        <SheetRow title={hasProblems ? 'Close' : 'Cancel'} chevron={false} onTap={adding ? undefined : onCancel} />
      </SheetRows>
    </div>
  );
}

function ImportRow({ item, confirming, removing, onAskRemove, onRemove, onKeep }: {
  item: ImportList['imports'][number]; confirming: boolean; removing: boolean;
  onAskRemove: (id: string) => void; onRemove: (id: string) => void; onKeep: () => void;
}) {
  const n = item.added.toLocaleString('en-US');
  return (
    <li data-import-row className="flex flex-col gap-2 border-t border-white/[0.08] px-4 py-2 first:border-t-0">
      <div className="flex min-h-[38px] items-center gap-3">
        <span className="min-w-0 flex-1 text-[16px] tabular-nums">{importRowLabel(item.at, item.added)}</span>
        {!confirming && <RowAction onTap={() => onAskRemove(item.id)}>Remove</RowAction>}
      </div>
      {confirming && (
        <div className="flex flex-col gap-2 pb-1">
          <p className="text-[15px] leading-[1.4] text-[#D9D8DE]">
            Remove these {n} {item.added === 1 ? 'climb' : 'climbs'} from your pyramid?
          </p>
          <div className="flex gap-2">
            <RowAction danger disabled={removing} onTap={() => onRemove(item.id)}>
              Remove
            </RowAction>
            <RowAction disabled={removing} onTap={onKeep}>
              Keep
            </RowAction>
          </div>
        </div>
      )}
    </li>
  );
}

export function ImportRows(p: ImportCsvViewProps) {
  const busy = p.phase.kind === 'checking' || p.phase.kind === 'adding';
  return (
    <div data-import>
      <PageText muted>
        Add climbs you logged somewhere else. Use our template: date, grade (V0 to V17), and optionally send or flash, stars from 1 to 5, and a note.
        Imported climbs count in your pyramid but not in the game.
      </PageText>
      <input ref={p.inputRef} type="file" accept=".csv,text/csv" tabIndex={-1} aria-hidden="true" className="hidden" onChange={p.onFile} />
      <SheetRows>
        <SheetRow title="Import past climbs (CSV)" chevron={false} onTap={busy ? undefined : p.onPick} attrs={{ 'aria-disabled': busy || undefined }} />
        <LinkRow title="Download the template" href="/vekt-logbook-template.csv" download />
      </SheetRows>
      {/* GroupNote's place and size; a status, so no alert role inside it. */}
      <div role="status" className="mx-8 mt-2 text-[13px] leading-[1.35] font-medium empty:hidden">
        {p.phase.kind === 'checking' && <p className="text-[#8E8D95]">Checking your file.</p>}
        {p.phase.kind === 'done' && (
          <p>
            Added {p.phase.added.toLocaleString('en-US')} {p.phase.added === 1 ? 'climb' : 'climbs'}.
          </p>
        )}
      </div>
      {p.phase.kind === 'error' && <GroupNote alert>{p.phase.line}</GroupNote>}
      {(p.phase.kind === 'preview' || p.phase.kind === 'adding') && <PreviewGroup preview={p.phase.preview} adding={p.phase.kind === 'adding'} onAdd={p.onAdd} onCancel={p.onCancel} />}
      {p.imports.length > 0 && (
        <SheetRows>
          <ul data-import-list className="contents">
            {p.imports.map((item) => (
              <ImportRow key={item.id} item={item} confirming={p.confirmId === item.id} removing={p.removing} onAskRemove={p.onAskRemove} onRemove={p.onRemove} onKeep={p.onKeep} />
            ))}
          </ul>
        </SheetRows>
      )}
      {p.removeError && <GroupNote alert>{p.removeError}</GroupNote>}
    </div>
  );
}
