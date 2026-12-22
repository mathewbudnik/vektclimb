import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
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

  it('draws the question line above the two tiles; a destructive Yes is red, any other the pink fill', () => {
    const red = renderToStaticMarkup(<ConfirmQuestion question={{ text: 'Delete 2 climbs?', yes: 'Delete', no: 'Cancel', destructive: true, resolve: noop }} />);
    expect(red).toMatch(/<p[^>]*>Delete 2 climbs\?<\/p><div[^>]*><div data-glass-confirm/);
    expect(red).toMatch(/data-control="confirm-yes"[^>]*style="color:var\(--red\)"[^>]*>Delete</);
    expect(red).not.toContain('vekt-glass-fill');
    const pink = renderToStaticMarkup(<GlassConfirm yes="Set it now" no="Cancel" destructive={false} onYes={noop} onNo={noop} />);
    expect(pink).toMatch(/data-control="confirm-yes"[^>]*class="vekt-glass vekt-glass-fill/);
    expect(pink).not.toContain('var(--red)');
  });

  it('a question with no destructive flag answers in the pink fill, not red (the reset plan\'s one-answer statements)', () => {
    const h = renderToStaticMarkup(<ConfirmQuestion question={{ text: 'A head setter has to reset that one.', yes: 'OK', resolve: noop }} />);
    expect(h).toMatch(/data-control="confirm-yes"[^>]*class="vekt-glass vekt-glass-fill/);
    expect(h).not.toContain('var(--red)');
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
