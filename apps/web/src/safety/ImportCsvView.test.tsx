import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ImportCsvView, type ImportCsvViewProps, type ImportPhase } from './ImportCsvView';

const noop = () => {};
const AT = new Date(2026, 11, 12, 12).getTime();
const view = (phase: ImportPhase, over: Partial<ImportCsvViewProps> = {}) =>
  renderToStaticMarkup(
    <ImportCsvView phase={phase} imports={[]} confirmId={null} removing={false} removeError="" inputRef={null} onFile={noop} onPick={noop} onAdd={noop} onCancel={noop} onAskRemove={noop} onRemove={noop} onKeep={noop} {...over} />,
  );
const preview = (over: Record<string, unknown> = {}) => ({ toAdd: 212, alreadyImported: 3, errorCount: 0, errors: [], sample: [], ...over });

describe('ImportCsvView', () => {
  it('idle: blurb, template link, a file input for csv and the button', () => {
    const html = view({ kind: 'idle' });
    expect(html).toContain('Import past climbs (CSV)');
    expect(html).toContain('href="/vekt-logbook-template.csv"');
    expect(html).toContain('Download the template');
    expect(html).toContain('accept=".csv,text/csv"');
    expect(html).toContain('not in the game');
    expect(html).toContain('min-h-11');
  });
  it('checking', () => {
    const html = view({ kind: 'checking' });
    expect(html).toContain('Checking your file.');
    expect(html).toContain('disabled');
  });
  it('preview without problems offers Add N climbs and Cancel', () => {
    const html = view({ kind: 'preview', preview: preview() });
    expect(html).toContain('212 climbs to add · 3 already imported');
    expect(html).toContain('Add 212 climbs');
    expect(html).toContain('Cancel');
    expect(html).not.toContain('Fix these rows');
  });
  it('preview with problems lists them and has no Add button', () => {
    const html = view({ kind: 'preview', preview: preview({ errorCount: 25, errors: [{ line: 14, column: 'grade', message: 'Use V grades, V0 to V17' }] }) });
    expect(html).toContain('Line 14: Use V grades, V0 to V17');
    expect(html).toContain('And 24 more.');
    expect(html).toContain('Fix these rows and choose the file again.');
    expect(html).not.toContain('Add 212');
    expect(html).toContain('break-words');
  });
  it('preview with nothing new has no Add button', () => {
    const html = view({ kind: 'preview', preview: preview({ toAdd: 0, alreadyImported: 212 }) });
    expect(html).toContain('0 climbs to add · 212 already imported');
    expect(html).toContain('Every climb in this file is already imported.');
    expect(html).not.toMatch(/Add \d/);
  });
  it('done and error lines', () => {
    expect(view({ kind: 'done', added: 3 })).toContain('Added 3 climbs.');
    expect(view({ kind: 'done', added: 1 })).toContain('Added 1 climb.');
    expect(view({ kind: 'error', line: 'That file is over 256 KB.' })).toContain('That file is over 256 KB.');
  });
  it('lists past imports with Remove, and asks before removing', () => {
    const imports = [{ id: 'i1', at: AT, added: 212 }];
    const row = view({ kind: 'idle' }, { imports });
    expect(row).toContain('data-import-row');
    expect(row).toContain('12 Dec 2026 · 212 climbs');
    expect(row).toContain('Remove');
    expect(row).not.toContain('from your pyramid?');
    const ask = view({ kind: 'idle' }, { imports, confirmId: 'i1' });
    expect(ask).toContain('Remove these 212 climbs from your pyramid?');
    expect(ask).toContain('Keep');
  });
  it('uses no game words, due wording or exclamation marks', () => {
    const html = view({ kind: 'preview', preview: preview() }, { imports: [{ id: 'i1', at: AT, added: 2 }], confirmId: 'i1' });
    expect(html).not.toMatch(/!|\bdue\b|\bXP\b/i);
  });
});
