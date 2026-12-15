import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ImportCsvViewProps, ImportPhase } from '../safety/ImportCsvView';
import { ImportRows } from './ImportRows';

const noop = () => {};
const AT = new Date(2026, 11, 12, 12).getTime();
const rows = (phase: ImportPhase, over: Partial<ImportCsvViewProps> = {}) =>
  renderToStaticMarkup(
    <ImportRows phase={phase} imports={[]} confirmId={null} removing={false} removeError="" inputRef={null} onFile={noop} onPick={noop} onAdd={noop} onCancel={noop} onAskRemove={noop} onRemove={noop} onKeep={noop} {...over} />,
  );
const preview = (over: Record<string, unknown> = {}) => ({ toAdd: 212, alreadyImported: 3, errorCount: 0, errors: [], sample: [], ...over });

describe('the CSV import in the Settings sheet', () => {
  it('idle: the line, the file input, the import row and the template to save, as kit rows', () => {
    const html = rows({ kind: 'idle' });
    expect(html).toContain('not in the game');
    expect(html).toContain('accept=".csv,text/csv"');
    expect(html).toMatch(/<button[^>]*vekt-glass-row[^>]*>.*Import past climbs \(CSV\)/);
    expect(html).toMatch(/<a href="\/vekt-logbook-template.csv"[^>]*download=""/);
    expect(html).not.toContain('text-yours');
  });
  it('preview: the counts, then Add N climbs and Cancel as rows; with problems, no Add', () => {
    const html = rows({ kind: 'preview', preview: preview() });
    expect(html).toContain('data-import-preview');
    expect(html).toContain('212 climbs to add · 3 already imported');
    expect(html).toContain('Add 212 climbs');
    expect(html).toContain('Cancel');
    const bad = rows({ kind: 'preview', preview: preview({ errorCount: 2, errors: [{ line: 14, column: 'grade', message: 'Use V grades, V0 to V17' }] }) });
    expect(bad).toContain('Line 14: Use V grades, V0 to V17');
    expect(bad).toContain('Fix these rows and choose the file again.');
    expect(bad).not.toContain('Add 212');
    expect(bad).toContain('Close');
  });
  it('an import is a row with Remove; asking first, the Remove that takes the climbs away is red', () => {
    const imports = [{ id: 'i1', at: AT, added: 212 }];
    const html = rows({ kind: 'idle' }, { imports });
    expect(html).toContain('data-import-row');
    expect(html).toContain('12 Dec 2026 · 212 climbs');
    expect(html).not.toContain('text-[#FF6961]');
    const asking = rows({ kind: 'idle' }, { imports, confirmId: 'i1' });
    expect(asking).toContain('Remove these 212 climbs from your pyramid?');
    expect(asking).toMatch(/text-\[#FF6961\]">Remove</);
    expect(asking).toContain('Keep');
  });
  it('done and failed lines', () => {
    expect(rows({ kind: 'done', added: 3 })).toContain('Added 3 climbs.');
    expect(rows({ kind: 'error', line: 'That file is over 256 KB.' })).toContain('role="alert"');
  });
});
