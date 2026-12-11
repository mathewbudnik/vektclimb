import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AscentMenu, DeleteConfirm, EditPanel, MenuList } from './AscentMenu';

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const noop = () => {};

describe('AscentMenu', () => {
  it('closed: one ⋯ button with its label and 44 px size', () => {
    const html = renderToStaticMarkup(<AscentMenu c={{ ascentId: 'a1', scored: true, note: null, canMoveDay: true }} sessionDay="2026-12-01" gameOn={false} onChanged={noop} />);
    expect(html.match(/<button/g)?.length).toBe(1);
    expect(html).toContain('aria-label="More for this send"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('size-11');
  });
});

describe('MenuList', () => {
  it('lists Edit and Delete at 44 px', () => {
    const html = renderToStaticMarkup(<MenuList onEdit={noop} onDelete={noop} />);
    expect(html).toContain('role="menu"');
    expect(text(html)).toContain('Edit');
    expect(text(html)).toContain('Delete');
    expect(html.match(/min-h-\[44px\]/g)?.length).toBe(2);
  });
});

describe('DeleteConfirm', () => {
  const render = (gameOn: boolean, scored: boolean, error: string | null = null) => text(renderToStaticMarkup(<DeleteConfirm gameOn={gameOn} scored={scored} busy={false} error={error} onDelete={noop} onKeep={noop} />));
  it('asks plainly with Delete and Keep', () => {
    const t = render(false, true);
    expect(t).toContain('Delete this send?');
    expect(t).toContain("It comes off your sessions and pyramid. This can't be undone.");
    expect(t).toContain('Delete');
    expect(t).toContain('Keep');
    expect(t).not.toContain('Points and walls');
  });
  it('the game line only with the game on and a scored send', () => {
    expect(render(true, true)).toContain('Points and walls it took stay as they are.');
    expect(render(true, false)).not.toContain('Points and walls');
  });
  it('shows an error line and keeps the buttons', () => {
    const t = render(false, false, "Couldn't save. Check your connection and try again.");
    expect(t).toContain("Couldn't save.");
    expect(t).toContain('Keep');
  });
  it('both buttons are 44 px', () => {
    const html = renderToStaticMarkup(<DeleteConfirm gameOn={false} scored={false} busy={false} error={null} onDelete={noop} onKeep={noop} />);
    expect(html.match(/min-h-\[44px\]/g)?.length).toBe(2);
  });
});

describe('EditPanel', () => {
  const render = (canMoveDay: boolean, note: string | null = null) =>
    renderToStaticMarkup(<EditPanel canMoveDay={canMoveDay} sessionDay="2026-12-01" savedNote={note ?? ''} busy={false} error={null} onSave={noop} onCancel={noop} />);
  it('has the day picker and the note form when the day can move', () => {
    const html = render(true, 'hello');
    expect(html).toContain('data-log-when="pick"');
    expect(html).toContain('data-note-form');
    expect(html).toContain('hello');
    expect(html).not.toContain("The day can't be changed");
  });
  it("hides the day and says so when it can't move", () => {
    const html = render(false);
    expect(html).not.toContain('data-log-when');
    expect(text(html)).toContain("The day can't be changed on this send.");
    expect(html).toContain('data-note-form');
  });
});
