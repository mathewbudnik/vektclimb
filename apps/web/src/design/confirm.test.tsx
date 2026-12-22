import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmQuestion, GlassConfirm, answerAsk, ask, openAsk } from './confirm';

const noop = () => {};

describe('the one confirm (D16)', () => {
  it('answers Yes and No through a promise, and closes', async () => {
    const yes = ask('Strip 3 climbs?', { yes: 'Strip', no: 'Cancel', destructive: true });
    expect(openAsk()).toMatchObject({ text: 'Strip 3 climbs?', yes: 'Strip', no: 'Cancel', destructive: true });
    answerAsk(true);
    expect(await yes).toBe(true);
    expect(openAsk()).toBeNull();
    const no = ask('Leave without saving?', { yes: 'Leave', no: 'Stay' });
    answerAsk(false);
    expect(await no).toBe(false);
  });

  it('a newer question answers the open one No', async () => {
    const first = ask('First?', { yes: 'Yes', no: 'No' });
    const second = ask('Second?', { yes: 'Yes', no: 'No' });
    expect(await first).toBe(false);
    expect(openAsk()?.text).toBe('Second?');
    answerAsk(true);
    expect(await second).toBe(true);
  });

  it('gives focus back to the control that asked when it closes, the first asker when a newer question replaced it, and not to one the answer removed', async () => {
    const focused: string[] = [];
    const control = (name: string, isConnected = true) => ({ isConnected, focus: () => focused.push(name) });
    const doc = { activeElement: control('menu row') as unknown };
    vi.stubGlobal('document', doc);
    try {
      const first = ask('First?', { yes: 'Yes', no: 'No' });
      doc.activeElement = control('confirm tile');
      const second = ask('Second?', { yes: 'Yes', no: 'No' });
      await first;
      answerAsk(false);
      await second;
      expect(focused).toEqual(['menu row']);
      doc.activeElement = control('delete row', false);
      const third = ask('Delete?', { yes: 'Delete', no: 'Cancel', destructive: true });
      answerAsk(true);
      await third;
      expect(focused).toEqual(['menu row']);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('draws the question line above the two tiles; a destructive Yes is red, any other the pink fill', () => {
    const red = renderToStaticMarkup(<ConfirmQuestion question={{ text: 'Delete 2 climbs?', yes: 'Delete', no: 'Cancel', destructive: true, resolve: noop }} />);
    expect(red).toMatch(/<p[^>]*>Delete 2 climbs\?<\/p><div[^>]*><div data-glass-confirm/);
    expect(red).toMatch(/data-control="confirm-yes"[^>]*style="color:var\(--ink-vermilion-text\)"[^>]*>Delete</);
    expect(red).not.toContain('vekt-glass-fill');
    const pink = renderToStaticMarkup(<GlassConfirm yes="Set it now" no="Cancel" destructive={false} onYes={noop} onNo={noop} />);
    expect(pink).toMatch(/data-control="confirm-yes"[^>]*class="vekt-glass vekt-glass-fill/);
    expect(pink).not.toContain('var(--ink-vermilion-text)');
  });

  it('a question with no destructive flag answers in the pink fill, not red (the reset plan\'s one-answer statements)', () => {
    const h = renderToStaticMarkup(<ConfirmQuestion question={{ text: 'A head setter has to reset that one.', yes: 'OK', resolve: noop }} />);
    expect(h).toMatch(/data-control="confirm-yes"[^>]*class="vekt-glass vekt-glass-fill/);
    expect(h).not.toContain('var(--ink-vermilion-text)');
    expect(h).not.toContain('confirm-no');
  });

  it('with no No it is one wide answer (what a browser alert said)', () => {
    const h = renderToStaticMarkup(<GlassConfirm yes="OK" destructive={false} onYes={noop} />);
    expect(h).toContain('grid-cols-1');
    expect(h).not.toContain('confirm-no');
  });

  it('no browser confirm or alert box is left in the app', () => {
    const root = join(__dirname, '..');
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && /window\.(confirm|alert)\s*\(/.test(readFileSync(p, 'utf8'))) hits.push(p.slice(root.length + 1));
      }
    };
    walk(root);
    expect(hits).toEqual([]);
  });
});
