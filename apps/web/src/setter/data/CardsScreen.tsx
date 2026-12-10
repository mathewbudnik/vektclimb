// /setter/$gym/cards?wall=&set=: print climb tags for a wall's current or planned set. Pick the climbs (all by default),
// what the tags show (the gym's saved choice) and a layout, look at the A4 or Letter sheets, then print through the
// browser. The tag itself is described in tagLayout.ts.
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { DEFAULT_TAG_SETTINGS, TAG_FIELDS_OPTIONAL, TAG_LAYOUTS, TAG_PAPERS, type SetterSet, type TagSettings } from '@vekt/shared';
import { useSetterGym, useSetterWall, wallLabel } from '../api';
import { DATA_KEYS, saveTagSettings, useClimberView } from '../apiData';
import { chipTall, select } from '../fields';
import { gradeLabel } from '../grades';
import { useWallKind } from '../apiRopes';
import { useGymTags } from '../apiTags';
import { Note, SetterShell, primary } from '../SetterShell';
import { GAP_MM, LAYOUT_MM, MARGIN_MM, PAPER_MM, grid, pages, tagContent, type TagContent } from './tagLayout';
import './cards.css';

type Search = { wall?: string; set?: 'current' | 'pending' };
const PX_PER_MM = 96 / 25.4;

/** A QR as an SVG path, two modules of quiet zone around it. */
export function QrSvg({ text }: { text: string }) {
  const path = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 2} ${r + 2}h1v1h-1z`;
    return { d, size: n + 4 };
  }, [text]);
  return (
    <svg viewBox={`0 0 ${path.size} ${path.size}`} shapeRendering="crispEdges" role="img" aria-label={`QR code for ${text}`}>
      <rect width={path.size} height={path.size} fill="#fff" />
      <path d={path.d} fill="#000" />
    </svg>
  );
}

function CutMarks() {
  // Ticks 2.5 mm long at each corner, drawn in the 3 mm of gap around the tag.
  const t = 2.5;
  return (
    <svg className="vt-cut" aria-hidden="true">
      {[
        ['0', '3mm', `${t}mm`, '3mm'],
        ['3mm', '0', '3mm', `${t}mm`],
        [`calc(100% - ${t}mm)`, '3mm', '100%', '3mm'],
        ['calc(100% - 3mm)', '0', 'calc(100% - 3mm)', `${t}mm`],
        ['0', 'calc(100% - 3mm)', `${t}mm`, 'calc(100% - 3mm)'],
        ['3mm', `calc(100% - ${t}mm)`, '3mm', '100%'],
        [`calc(100% - ${t}mm)`, 'calc(100% - 3mm)', '100%', 'calc(100% - 3mm)'],
        ['calc(100% - 3mm)', `calc(100% - ${t}mm)`, 'calc(100% - 3mm)', '100%'],
      ].map(([x1, y1, x2, y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#000" strokeWidth="0.25mm" />
      ))}
    </svg>
  );
}

export function Tag({ t, layout }: { t: TagContent; layout: TagSettings['layout'] }) {
  const size = LAYOUT_MM[layout];
  const band = t.hex ? (t.hex2 ? `linear-gradient(90deg, ${t.hex} 50%, ${t.hex2} 50%)` : t.hex) : '#fff';
  return (
    <div className={`vt-tag vt-tag--${layout}`} style={{ width: `${size.w}mm`, height: `${size.h}mm` }} data-tag={t.id}>
      <CutMarks />
      <p className="vt-wall">{t.wallLine}</p>
      <div className="vt-main">
        <p className="vt-grade">{t.grade}</p>
        {t.extras.length > 0 && (
          <div className="vt-extras">
            {t.extras.map((x) => (
              <p key={x.key}>{x.text}</p>
            ))}
          </div>
        )}
      </div>
      <div className="vt-qr">
        <QrSvg text={t.qr} />
      </div>
      <div className="vt-band" style={{ background: band }}>
        <span className="vt-band-name">{t.colorName}</span>
      </div>
    </div>
  );
}

export function Sheets({ tags, settings }: { tags: TagContent[]; settings: TagSettings }) {
  const paper = PAPER_MM[settings.paper];
  const size = LAYOUT_MM[settings.layout];
  const { cols, rows } = grid(settings.layout, settings.paper);
  return (
    <>
      {pages(tags, cols * rows).map((page, i) => (
        <div
          key={i}
          className="vt-sheet"
          aria-label={`Sheet ${i + 1}`}
          style={{ width: `${paper.w}mm`, height: `${paper.h}mm`, padding: `${MARGIN_MM}mm`, gap: `${GAP_MM}mm`, gridTemplateColumns: `repeat(${cols}, ${size.w}mm)`, gridAutoRows: `${size.h}mm` }}
        >
          {page.map((t) => (
            <Tag key={t.id} t={t} layout={settings.layout} />
          ))}
        </div>
      ))}
    </>
  );
}

/** The print copy, outside the app's frame so it is the only thing on the page when printing. */
function PrintCopy({ tags, settings }: { tags: TagContent[]; settings: TagSettings }) {
  const paper = PAPER_MM[settings.paper];
  return createPortal(
    <div className="vt-print">
      <style>{`@page { size: ${paper.w}mm ${paper.h}mm; margin: 0; }`}</style>
      <Sheets tags={tags} settings={settings} />
    </div>,
    document.body,
  );
}

/** How far to zoom the on-screen sheets so a page fits the column; measured once the preview is on the page. */
function usePreviewZoom(paperMm: number) {
  const [el, ref] = useState<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(0.5);
  useEffect(() => {
    if (!el) return;
    const fit = () => setZoom(Math.min(1, el.clientWidth / (paperMm * PX_PER_MM)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, paperMm]);
  return { ref, zoom };
}

/** Print waits for the gym's tag names, so no card goes on the wall reading "Gym tag"; a failed read says so. */
export const printBlocked = (q: { isSuccess: boolean; isError: boolean }): { blocked: boolean; line: string | null } => ({
  blocked: !q.isSuccess,
  line: q.isError ? 'The gym’s tag names didn’t load, so Print is off. Reload the page to try again.' : null,
});

function Chooser({ slug, wallId, which }: { slug: string; wallId: string; which: 'current' | 'pending' }) {
  const gym = useSetterGym(slug);
  const wall = useSetterWall(wallId);
  const kind = useWallKind(slug, wallId);
  const gymTagsQuery = useGymTags(slug);
  const gymTags = useMemo(() => gymTagsQuery.data ?? [], [gymTagsQuery.data]);
  const held = printBlocked(gymTagsQuery);
  const view = useClimberView(slug);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [picked, setPicked] = useState<Set<string> | null>(null); // null = all
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const settings = view.data?.tags ?? DEFAULT_TAG_SETTINGS;
  const hideSetters = view.data?.view.hideSetters ?? false;
  const { ref, zoom } = usePreviewZoom(PAPER_MM[settings.paper].w);
  useEffect(() => setPicked(null), [wallId, which]);

  const set: SetterSet | null = wall.data ? (which === 'pending' ? wall.data.pending : wall.data.current) : null;
  const staffNames = useMemo(() => new Map((gym.data?.staff ?? []).map((s) => [s.id, s.name])), [gym.data]);
  const climbs = useMemo(() => (set ? set.climbs.filter((c) => !c.stripped) : []), [set]);
  const tags = useMemo(() => {
    if (!gym.data || !wall.data || !set) return [];
    const ctx = { gymSlug: gym.data.slug, wallId: wall.data.id, wallLine: wallLabel(slug, wall.data.name), colors: gym.data.colors, staffNames, setDate: set.setDate, kind, tags: gymTags };
    return climbs.filter((c) => !picked || picked.has(c.id)).map((c) => tagContent(c, ctx, settings));
  }, [gym.data, wall.data, set, climbs, picked, settings, staffNames, slug, kind, gymTags]);

  const save = async (next: TagSettings) => {
    qc.setQueryData(DATA_KEYS.view(slug), (old: typeof view.data) => (old ? { ...old, tags: next } : old));
    try {
      const saved = await saveTagSettings(slug, next);
      qc.setQueryData(DATA_KEYS.view(slug), saved);
      setSaveNote('Saved for the gym.');
    } catch {
      setSaveNote('That didn’t save. Try again.');
      void qc.invalidateQueries({ queryKey: DATA_KEYS.view(slug) });
    }
  };
  const toggle = (id: string) => {
    const now = new Set(picked ?? climbs.map((c) => c.id));
    if (now.has(id)) now.delete(id);
    else now.add(id);
    setPicked(now);
  };

  if (wall.isPending || view.isPending) return <Note>Loading…</Note>;
  if (!wall.data) return <Note>That wall didn’t load. Go back and pick it again.</Note>;
  const has = { current: !!wall.data.current, pending: !!wall.data.pending };
  const { cols, rows } = grid(settings.layout, settings.paper);
  const sheetCount = Math.ceil(tags.length / (cols * rows));

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Which set">
        {(['current', 'pending'] as const).map((w) => (
          <button
            key={w}
            type="button"
            className={chipTall}
            aria-pressed={which === w}
            disabled={!has[w]}
            onClick={() => void navigate({ to: '/setter/$gym/cards', params: { gym: slug }, search: { wall: wallId, set: w }, replace: true })}
          >
            {w === 'current' ? 'Up now' : 'Planned'}
            {!has[w] && <span className="font-normal text-fg-muted"> (none)</span>}
          </button>
        ))}
      </div>

      {!set ? (
        <p className="text-[15px] text-fg-muted">{which === 'pending' ? 'This wall has no planned set.' : 'Nothing is up on this wall.'}</p>
      ) : climbs.length === 0 ? (
        <p className="text-[15px] text-fg-muted">This set has no climbs yet.</p>
      ) : (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 flex w-full items-center justify-between gap-3 text-[17px] font-semibold">
              <span>Climbs</span>
              <span className="flex gap-2 text-[15px]">
                <button type="button" className="min-h-11 px-2 font-semibold underline underline-offset-2" onClick={() => setPicked(null)}>All</button>
                <button type="button" className="min-h-11 px-2 font-semibold underline underline-offset-2" onClick={() => setPicked(new Set())}>None</button>
              </span>
            </legend>
            <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
              {climbs.map((c) => {
                const color = gym.data?.colors.find((k) => k.id === c.colorId);
                return (
                  <li key={c.id}>
                    <label className="flex min-h-11 items-center gap-3 border-b border-hair text-[15px]">
                      <input type="checkbox" className="size-5 accent-[var(--color-fg)]" checked={!picked || picked.has(c.id)} onChange={() => toggle(c.id)} />
                      <span className="size-4 shrink-0 rounded-full border border-hair-strong" style={{ background: color?.hex ?? 'transparent' }} aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{color?.name.toLowerCase() ?? 'no colour'}</span>
                      <span className="font-semibold tabular-nums">{gradeLabel(c.grade, kind)}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>

          <section className="flex flex-col gap-3" aria-label="What tags show">
            <h2 className="text-[17px] font-semibold">What tags show</h2>
            <p className="text-[14px] text-fg-muted">Always: the grade, the colour band with its name, the QR and the wall. Add:</p>
            <div className="flex flex-wrap gap-2">
              {TAG_FIELDS_OPTIONAL.map((field) => {
                const locked = field.key === 'setters' && hideSetters;
                return (
                  <button
                    key={field.key}
                    type="button"
                    className={chipTall}
                    aria-pressed={settings.fields[field.key]}
                    disabled={locked}
                    onClick={() => void save({ ...settings, fields: { ...settings.fields, [field.key]: !settings.fields[field.key] } })}
                  >
                    {field.label}
                  </button>
                );
              })}
            </div>
            {hideSetters && <p className="text-[14px] text-fg-muted">Setter names are off: the gym hides them from climbers.</p>}
            <h3 className="mt-2 text-[15px] font-semibold">Layout</h3>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Layout">
              {TAG_LAYOUTS.map((l) => (
                <button key={l} type="button" className={chipTall} aria-pressed={settings.layout === l} onClick={() => void save({ ...settings, layout: l })}>
                  {LAYOUT_MM[l].label} <span className="font-normal">{LAYOUT_MM[l].hint}</span>
                </button>
              ))}
            </div>
            <h3 className="mt-2 text-[15px] font-semibold">Paper</h3>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Paper">
              {TAG_PAPERS.map((p) => (
                <button key={p} type="button" className={chipTall} aria-pressed={settings.paper === p} onClick={() => void save({ ...settings, paper: p })}>
                  {PAPER_MM[p].label}
                </button>
              ))}
            </div>
            {saveNote && <p className="text-[14px] text-fg-muted" role="status">{saveNote}</p>}
          </section>

          <section className="flex flex-col gap-3" aria-label="Sheets">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[15px]">
                {tags.length} {tags.length === 1 ? 'tag' : 'tags'} on {sheetCount} {PAPER_MM[settings.paper].label} {sheetCount === 1 ? 'sheet' : 'sheets'}, {cols * rows} to a sheet.
              </p>
              <button type="button" className={primary} disabled={tags.length === 0 || held.blocked} onClick={() => window.print()}>
                Print tags
              </button>
            </div>
            {held.line && <p className="text-[14px] text-ink-vermilion-text" role="alert">{held.line}</p>}
            <p className="text-[14px] text-fg-muted">Print at 100% scale (not “fit to page”). Cut along the corner marks. Each QR opens this wall on the VEKT map.</p>
            <div ref={ref} className="min-w-0">
              <div className="flex flex-col gap-4" style={{ zoom }}>
                <Sheets tags={tags} settings={settings} />
              </div>
            </div>
          </section>
          <PrintCopy tags={tags} settings={settings} />
        </>
      )}
    </div>
  );
}

export function CardsScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const search = useSearch({ strict: false }) as Search;
  const navigate = useNavigate();
  const gym = useSetterGym(slug);
  const title = 'Cards';
  if (gym.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const shell = { slug: gym.data.slug, name: gym.data.name, role: gym.data.role };
  const wallId = search.wall && gym.data.walls.some((w) => w.id === search.wall) ? search.wall : '';
  return (
    <SetterShell gym={shell} title={title}>
      <div className="flex min-w-0 flex-col gap-5 px-4 py-5 lg:max-w-[1100px] lg:px-8">
        <p className="text-[15px] text-fg-muted">Print the tags that go up beside each climb.</p>
        <label className="flex flex-col gap-1 text-[15px] font-semibold sm:max-w-md">
          Wall
          <select
            className={select}
            value={wallId}
            onChange={(e) => void navigate({ to: '/setter/$gym/cards', params: { gym: slug }, search: e.target.value ? { wall: e.target.value, set: search.set } : {}, replace: true })}
          >
            <option value="">Pick a wall</option>
            {gym.data.walls.map((w) => (
              <option key={w.id} value={w.id}>
                {wallLabel(slug, w.name)}
                {w.climbs ? ` (${w.climbs} up)` : ''}
                {w.pending ? ', planned set' : ''}
              </option>
            ))}
          </select>
        </label>
        {wallId && <Chooser slug={slug} wallId={wallId} which={search.set ?? 'current'} />}
      </div>
    </SetterShell>
  );
}
