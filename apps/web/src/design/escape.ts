// Escape that a text field keeps: an IME cancelling what is being composed, or a box holding a draft (a comment, a
// reply). The first Escape leaves the box, marked handled so no page pops and no sheet closes and the text stays; the next
// one closes as before. The sheets' Escape listeners all skip a key already marked handled.
const TEXT_INPUTS = new Set(['text', 'search', 'email', 'url', 'tel', 'number', 'password']);

type Field = { tagName?: string; type?: string; value?: string; blur?: () => void };

export function fieldKeepsEscape(e: { isComposing: boolean; target: EventTarget | null; preventDefault(): void }): boolean {
  if (e.isComposing) return true;
  const t = e.target as Field | null;
  const typing = t?.tagName === 'TEXTAREA' || (t?.tagName === 'INPUT' && TEXT_INPUTS.has(t.type ?? 'text'));
  if (!typing || !t.value) return false;
  e.preventDefault();
  t.blur?.();
  return true;
}
