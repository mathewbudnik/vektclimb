// The sheets open right now, the one opened last on top. A sheet can open over another (Swap over the entry sheet):
// Escape then closes only the top one, and the page behind scrolls again only when the last one has closed.
type Body = { style: { overflow: string } };

const open: object[] = [];
let before = '';

export const openSheets = (): readonly object[] => [...open];

/** A sheet opened. The first one stops the page behind from scrolling. */
export function openSheet(id: object, body: Body): void {
  if (open.includes(id)) return;
  if (open.length === 0) {
    before = body.style.overflow;
    body.style.overflow = 'hidden';
  }
  open.push(id);
}

/** A sheet closed, in any order. When none is left the page scrolls as it did before. */
export function closeSheet(id: object, body: Body): void {
  const i = open.indexOf(id);
  if (i < 0) return;
  open.splice(i, 1);
  if (open.length === 0) body.style.overflow = before;
}

/** True for the sheet opened last: the one Escape closes. */
export const isTopSheet = (id: object): boolean => open[open.length - 1] === id;
