// A printed climb tag as data. The owner's definition is "not a hard definition yet": by default a tag shows the grade
// (large), a wide band in the hold colour with the colour's name written on it, the QR and the wall line. Setters, date
// set, style and gem are optional. Changing what a tag shows is a change here (and in TAG_FIELDS_OPTIONAL).
import { gradeLabelOf, tagLink, type SetterClimb, type SetterColor, type SetterTag, type TagLayout, type TagPaper, type TagSettings, type WallKind } from '@vekt/shared';
import { tagName } from '../tags';

/** A tag's size in millimetres, and how large its grade prints. */
export const LAYOUT_MM: Record<TagLayout, { w: number; h: number; label: string; hint: string }> = {
  wide: { w: 90, h: 55, label: 'Wide', hint: '90 × 55 mm' },
  narrow: { w: 55, h: 90, label: 'Narrow', hint: '55 × 90 mm' },
  small: { w: 56, h: 38, label: 'Small', hint: '56 × 38 mm' },
};
export const PAPER_MM: Record<TagPaper, { w: number; h: number; label: string }> = {
  a4: { w: 210, h: 297, label: 'A4' },
  letter: { w: 215.9, h: 279.4, label: 'Letter' },
};
/** The page margin and the gap between tags, where the cut marks sit. */
export const MARGIN_MM = 10;
export const GAP_MM = 6;

/** Columns and rows of a layout on a paper size. */
export function grid(layout: TagLayout, paper: TagPaper): { cols: number; rows: number } {
  const t = LAYOUT_MM[layout];
  const p = PAPER_MM[paper];
  const fit = (room: number, size: number) => Math.max(1, Math.floor((room - 2 * MARGIN_MM + GAP_MM) / (size + GAP_MM)));
  return { cols: fit(p.w, t.w), rows: fit(p.h, t.h) };
}

/** Items split into pages of `perPage`. */
export const pages = <T>(items: T[], perPage: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / perPage) }, (_, i) => items.slice(i * perPage, (i + 1) * perPage));

/** Everything one tag prints. `extras` are the optional lines in the order they print. */
export type TagContent = {
  id: string;
  grade: string;
  colorName: string;
  hex: string | null;
  hex2: string | null;
  wallLine: string;
  qr: string;
  extras: { key: string; text: string }[];
};

type Context = {
  gymSlug: string;
  wallId: string;
  wallLine: string;
  colors: SetterColor[];
  staffNames: Map<string, string>;
  setDate: number;
  tags?: SetterTag[]; // the gym's tags, to name the style; left out, the skill words
  kind?: WallKind; // a rope wall prints 5.x; boulder when left out
};

const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** One climb's tag: V grades on a boulder wall, 5.x on a rope wall. */
export function tagContent(climb: SetterClimb, ctx: Context, settings: TagSettings): TagContent {
  const color = ctx.colors.find((k) => k.id === climb.colorId);
  const f = settings.fields;
  const extras: TagContent['extras'] = [];
  if (f.setters && climb.setterIds.length) extras.push({ key: 'setters', text: climb.setterIds.map((id) => ctx.staffNames.get(id) ?? 'Former setter').join(', ') });
  if (f.dateSet) extras.push({ key: 'dateSet', text: `Set ${shortDate(climb.dateSet ?? ctx.setDate)}` });
  if (f.style && climb.tags.length) extras.push({ key: 'style', text: climb.tags.slice(0, 2).map((k) => tagName(ctx.tags ?? [], k)).join(', ') });
  if (f.gem && climb.gem) extras.push({ key: 'gem', text: 'Gem' });
  return {
    id: climb.id,
    grade: gradeLabelOf(climb.grade, ctx.kind ?? 'boulder'),
    colorName: color?.name ?? 'No colour',
    hex: color?.hex ?? null,
    hex2: color?.hex2 ?? null,
    wallLine: ctx.wallLine,
    qr: tagLink(ctx.gymSlug, ctx.wallId),
    extras,
  };
}
