// /setter/$gym/cards?wall=: print climb tags. The map is the picker: tap the walls to print, or take the walls set this
// week in one tap. The card at the foot shows the first sheet (tap it for every sheet, where a tap leaves a tag out), the
// tags to a sheet, and Print. What is up comes from the climber map's own read, so it is right whether the gym's climbs
// come from VEKT or from Plastic; the grades are staff's own read, for a gym that hides them on new sets. The tag itself is tagLayout.ts.
import { useQuery } from '@tanstack/react-query';
import { useParams, useRouterState, useSearch } from '@tanstack/react-router';
import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { GymPayload, GymSlug, RealGrades, SetterFloor } from '@vekt/shared';
import { fetchGym, noRetryIfMissing } from '../../gym/fetchGym';
import { printPage } from '../../native/print';
import { useSetterFloor, useSetterGym, wallLabel } from '../api';
import { useRealGrades } from '../apiData';
import { Btn } from '../fields';
import { GymFloorMap } from '../GymFloorMap';
import { Note, SetterShell } from '../SetterShell';
import { GRID, PAGE, SIZES, newWalls, pages, shortDate, tagLayout, tagSize, tagsOf, type Measure, type Size, type TagContent } from './tagLayout';
import './cards.css';

const PX_PER_MM = 96 / 25.4;
const THUMB_H = 96;

const widths = new Map<string, [number, number]>();
/** Measured once per text on the page itself, at the size it prints: the font sets small type wider. */
const measure: Measure = (text, weight, mm) => {
  const key = `${weight}|${mm.toFixed(1)}|${text}`;
  let w = widths.get(key);
  if (!w) {
    const el = document.createElement('span');
    el.textContent = text;
    el.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${weight} ${mm}mm Tag;letter-spacing:-0.02em`;
    document.body.append(el);
    const at = (s: number) => {
      el.style.fontStretch = `${s}%`;
      return el.getBoundingClientRect().width / (mm * PX_PER_MM);
    };
    w = [at(75), at(100)];
    el.remove();
    widths.set(key, w);
  }
  return w;
};

const qrs = new Map<string, string>();
/** Level L: fewer, bigger squares at the same small size. The white tag round it is its quiet zone. */
function qrOf(text: string): string {
  let url = qrs.get(text);
  if (!url) {
    const qr = qrcode(0, 'L');
    qr.addData(text);
    qr.make();
    url = qr.createDataURL(8, 0);
    qrs.set(text, url);
  }
  return url;
}

function Tag({ t, size, style }: { t: TagContent; size: Size; style?: CSSProperties }) {
  const l = tagLayout(size, t, measure);
  const at = (b: { x: number; y: number; w: number; h: number }) => ({ left: `${b.x}mm`, top: `${b.y}mm`, width: `${b.w}mm`, height: `${b.h}mm` });
  return (
    <div className="vt-tag" data-tag={t.id} style={style}>
      <img src={qrOf(t.qr)} alt="" className="vt-qr" style={at(l.qr)} />
      {l.lines.map((x) => (
        <div key={x.kind} style={{ ...at(x), fontSize: `${x.font.size}mm`, fontStretch: `${x.font.stretch}%`, lineHeight: `${x.h}mm`, fontWeight: x.kind === 'wall' ? 700 : 500 }}>
          {x.text}
        </div>
      ))}
      <svg className="vt-grade" style={at(l.grade)} viewBox={`0 0 ${l.grade.w} ${l.grade.h}`}>
        <text x={l.grade.w / 2} y={l.grade.h} fontSize={l.grade.font.size}>{t.grade}</text>
      </svg>
      <div className="vt-band" style={{ ...at(l.band), background: t.color2 ? `linear-gradient(90deg, ${t.color} 50%, ${t.color2} 50%)` : t.color }} />
    </div>
  );
}

function Sheet({ tags, size, out, onTag }: { tags: TagContent[]; size: Size; out?: ReadonlySet<string>; onTag?: (id: string) => void }) {
  const { cols, rows } = GRID[size];
  const { w, h } = tagSize(size);
  return (
    <div
      className="vt-sheet"
      style={{ width: `${PAGE.w}mm`, height: `${PAGE.h}mm`, padding: `${PAGE.margin}mm`, gap: `${PAGE.gap}mm`, gridTemplateColumns: `repeat(${cols}, ${w}mm)`, gridTemplateRows: `repeat(${rows}, ${h}mm)` }}
      onClick={onTag && ((e) => { const id = (e.target as HTMLElement).closest<HTMLElement>('[data-tag]')?.dataset.tag; if (id) onTag(id); })}
    >
      {tags.map((t) => (
        <Tag key={t.id} t={t} size={size} style={out?.has(t.id) ? { opacity: 0.2 } : undefined} />
      ))}
    </div>
  );
}

/** A sheet at its real size, scaled to `width` px. */
function Scaled({ width, children }: { width: number; children: ReactNode }) {
  return (
    <div className="relative shrink-0 overflow-hidden rounded-[3px]" style={{ width, height: (width * PAGE.h) / PAGE.w }}>
      <div className="absolute top-0 left-0 origin-top-left" style={{ transform: `scale(${width / (PAGE.w * PX_PER_MM)})` }}>{children}</div>
    </div>
  );
}

/** True once the tag's font is in: its widths are measured, so nothing is laid out or printed before it. */
function useTagFont(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void Promise.all([document.fonts.load('700 12px Tag'), document.fonts.load('500 12px Tag')]).finally(() => setReady(true));
  }, []);
  return ready;
}

const SIZE_KEY = 'vekt-tags-a-sheet';
const storedSize = (): Size => SIZES.find((s) => String(s) === localStorage.getItem(SIZE_KEY)) ?? 16;
const NO_COLORS = new Map();
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function Picker({ slug, gym, grades, floor, first }: { slug: string; gym: GymPayload; grades: RealGrades; floor: SetterFloor; first?: string }) {
  const { tags, ungraded } = useMemo(() => tagsOf(gym, grades, (n) => wallLabel(slug, n)), [gym, grades, slug]);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(first ? [first] : []));
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());
  const [size, setSize] = useState<Size>(storedSize);
  const [open, setOpen] = useState(false);
  const font = useTagFont();
  const [width, setWidth] = useState(window.innerWidth);
  useEffect(() => {
    const on = () => setWidth(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  const newest = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of tags) m.set(t.wallId, Math.max(m.get(t.wallId) ?? 0, t.setAt));
    return m;
  }, [tags]);
  const week = useMemo(() => newWalls(tags, Date.now()), [tags]);
  const mine = tags.filter((t) => picked.has(t.wallId));
  const printed = mine.filter((t) => !out.has(t.id));
  const per = GRID[size].cols * GRID[size].rows;
  const sheets = pages(printed, per);
  const bare = [...picked].reduce((n, id) => n + (ungraded.get(id) ?? 0), 0);
  const flip = (set: ReadonlySet<string>, id: string) => {
    const next = new Set(set);
    if (!next.delete(id)) next.add(id);
    return next;
  };

  return (
    <div className="absolute inset-0 overflow-hidden">
      <GymFloorMap
        floor={floor}
        slug={slug}
        climber={gym}
        mapFirst
        chips={false}
        picked={picked}
        colors={NO_COLORS}
        label={() => ''}
        nameOf={(n) => wallLabel(slug, n)}
        nameTag={(id) => (newest.get(id) ? { node: null, chars: 0, line: shortDate(newest.get(id)!) } : null)}
        onWall={(raw) => setPicked((p) => flip(p, raw.replace(/^name:/, '')))}
        cornerTop={12}
        className="h-full"
      />
      {open && (
        <div data-sheets className="absolute inset-0 z-20 flex flex-col items-center gap-5 overflow-y-auto bg-bg px-4 pt-20 pb-56">
          <p className="text-[14px] text-fg-muted">Tap a tag to leave it out</p>
          {pages(mine, per).map((page, i) => (
            <Scaled key={i} width={Math.min(width - 32, 640)}>
              <Sheet tags={page} size={size} out={out} onTag={(id) => setOut((o) => flip(o, id))} />
            </Scaled>
          ))}
        </div>
      )}
      <div data-print-card className="absolute inset-x-3 bottom-3 z-30 flex gap-3 rounded-[24px] bg-[#26262A] p-3 lg:right-auto lg:left-6 lg:w-[460px]">
        {picked.size === 0 ? (
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3 pl-2">
            <p className="text-[15px]">Tap the walls to print</p>
            {week.length > 0 && <Btn onClick={() => setPicked(new Set(week))}>This week’s walls</Btn>}
          </div>
        ) : (
          <>
            {font && !open && (
              <button type="button" aria-label="See every sheet" onClick={() => setOpen(true)} className="vekt-press shrink-0 self-center">
                <Scaled width={(THUMB_H * PAGE.w) / PAGE.h}>
                  <Sheet tags={sheets[0] ?? []} size={size} />
                </Scaled>
              </button>
            )}
            <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
              <p data-print-count className="text-[15px] leading-tight font-semibold tabular-nums">
                {`${count(printed.length, 'tag')}, ${count(sheets.length, 'sheet')}`}
                <span className="block text-[13px] font-normal text-fg-muted">
                  {`${size} to a sheet${bare ? `, ${bare} with no grade left out` : ''}`}
                </span>
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  aria-label="Tag size"
                  aria-valuetext={`${size} to a sheet`}
                  min={0}
                  max={SIZES.length - 1}
                  value={SIZES.length - 1 - SIZES.indexOf(size)}
                  onChange={(e) => {
                    const next = SIZES[SIZES.length - 1 - Number(e.target.value)]!;
                    localStorage.setItem(SIZE_KEY, String(next));
                    setSize(next);
                  }}
                  className="h-11 min-w-0 flex-1 cursor-pointer accent-[color:var(--setter-accent)]"
                />
                {open ? <Btn onClick={() => setOpen(false)}>Map</Btn> : null}
                <Btn kind="fill" disabled={!font || printed.length === 0} onClick={() => printPage('VEKT tags')}>
                  Print
                </Btn>
              </div>
            </div>
          </>
        )}
      </div>
      {font &&
        createPortal(
          <div className="vt-print">
            <style>{'@page { size: letter; margin: 0; }'}</style>
            {sheets.map((page, i) => (
              <Sheet key={i} tags={page} size={size} />
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}

export function CardsScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const { wall } = useSearch({ strict: false }) as { wall?: string };
  const info = useSetterGym(slug);
  const floor = useSetterFloor(slug);
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug as GymSlug), retry: noRetryIfMissing });
  const grades = useRealGrades(slug);
  const title = 'Print tags';
  // Opened from a wall's ⋮, Back returns to that wall.
  const from = useRouterState({ select: (r) => r.location.state.from });
  if (info.isError) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const shell = info.data && { slug: info.data.slug, name: info.data.name, role: info.data.role };
  if (floor.isError || gym.isError || grades.isError) return <SetterShell gym={shell} title={title}><Note>The map didn’t load. Reload and try again.</Note></SetterShell>;
  if (!shell || !floor.data || !gym.data || !grades.data) return <SetterShell gym={shell} title={title}><Note>Loading…</Note></SetterShell>;
  return (
    <SetterShell gym={shell} title={title} bare back={from ? { to: from, label: 'Back to the wall' } : { to: `/setter/${slug}`, search: { view: 'list' }, label: 'Back' }}>
      <Picker slug={slug} gym={gym.data} grades={grades.data} floor={floor.data} first={gym.data.walls.some((w) => w.id === wall) ? wall : undefined} />
    </SetterShell>
  );
}
