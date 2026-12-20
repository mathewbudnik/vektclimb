// Turns a Plastic snapshot (data/snapshots/*.json) into SEED-ONLY SQL for D1.
// The seed deletes and re-inserts the gym's walls/sets/climbs/regions, so it is only safe
// before play starts: its first statement aborts the whole file once any ascent exists
// for the gym (seed_guard CHECK). After that, the live sync (upserts) owns gym data.
// Pure: no I/O. The CLI lives in tools/import-snapshot.ts.
import { DEFAULT_CONFIG, parseGrade } from '@vekt/engine';
import type { GymSlug } from '@vekt/shared';
import { buildIsoWall, distToSeg, isoProject, regionsFromGeometry, simplifyPolyline, type Part, type Pt } from '@vekt/geometry';

export interface Snapshot {
  gym: { slug: GymSlug; sourceSlug: string; name: string; capturedAt: string; frame: [number, number] };
  walls: { sourceId: string; name: string; setDate: string; labelAt: Pt; polyline: Pt[]; zone?: Pt[] | null; parts?: Part[] | null }[];
  /** Plastic's traced floor outlines (data/snapshots/<name>.floor.json `lines`); absent = none. */
  floorLines?: Pt[][] | null;
  climbs: {
    sourceId: string;
    wallSourceId: string;
    wallName: string;
    grade: string; // "V0".."V12" or "V?"
    gradeId: string;
    consensus: string | null; // "v5 (solid)" | "N/A " | null
    holdColor: string;
    holdColor2: string | null;
    setDate: string;
    pin: Pt;
    ascentCount?: number | null; // absent on some climbs
    wallSetId: string;
    tagIds: string[];
    stripped: boolean;
  }[];
}

/** Tag ids as strings, whether Plastic sent a list or a single bare id. Stored tags go through it too: some were saved as the bare id. */
export function tagList(t: unknown): string[] {
  return (Array.isArray(t) ? t : [t]).filter((x) => typeof x === 'string' || typeof x === 'number').map(String);
}

type Hours = [open: string, close: string];
export interface GymMeta {
  address: string;
  timezone: string;
  lat: number;
  lng: number;
  openHours: Record<'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun', Hours>;
}

// Public info, looked up 2026-11-22: momentumclimbing.com/silver-street (address, hours;
// Sat/Sun 08:00–10:00 is members-only) and OpenStreetMap Nominatim (coordinates).
// Memorial and Katy hours and addresses: momentumclimbing.com/memorial and /katy, read 2026-11-27.
// Memorial and Katy coordinates equal the shared registry (packages/shared/src/gyms.ts); a test asserts it.
export const GYM_META: Record<GymSlug, GymMeta> = {
  sst: {
    address: '1401 Silver Street, Houston, TX 77007',
    timezone: 'America/Chicago',
    lat: 29.7712244,
    lng: -95.3774621,
    openHours: {
      mon: ['06:00', '23:00'],
      tue: ['06:00', '23:00'],
      wed: ['06:00', '23:00'],
      thu: ['06:00', '23:00'],
      fri: ['06:00', '23:00'],
      sat: ['08:00', '22:00'],
      sun: ['08:00', '20:00'],
    },
  },
  memorial: {
    address: '10516 Katy Fwy, Suite C & D, Houston, TX 77043',
    timezone: 'America/Chicago',
    lat: 29.785187,
    lng: -95.5588956,
    openHours: {
      mon: ['06:00', '23:00'],
      tue: ['06:00', '23:00'],
      wed: ['06:00', '23:00'],
      thu: ['06:00', '23:00'],
      fri: ['06:00', '23:00'],
      sat: ['08:00', '22:00'],
      sun: ['08:00', '20:00'],
    },
  },
  katy: {
    address: '25410 Katy Mills Parkway, Katy, TX 77494',
    timezone: 'America/Chicago',
    lat: 29.7751278,
    lng: -95.8161609,
    openHours: {
      mon: ['08:00', '23:00'],
      tue: ['08:00', '23:00'],
      wed: ['08:00', '23:00'],
      thu: ['08:00', '23:00'],
      fri: ['08:00', '23:00'],
      sat: ['08:00', '22:00'],
      sun: ['08:00', '20:00'],
    },
  },
};

const THIN_WALL_MAX_WIDTH_PX = 10;

/**
 * Rank of each pin along its wall (0-based), left to right in the iso view.
 * Position = arc length of the pin's projection onto the simplified polyline.
 * Most Plastic walls are thin closed outlines (out along one face, back along the other),
 * so on a thin closed line the position folds at half the length. A fat closed outline
 * (a free-standing boulder) is walked all the way round instead.
 */
export function spatialOrder(polyline: Pt[], pins: Pt[]): number[] {
  const line = simplifyPolyline(polyline);
  const cum = [0];
  for (let i = 1; i < line.length; i++) {
    cum.push(cum[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]));
  }
  const total = cum[cum.length - 1]!;
  const first = line[0]!;
  const last = line[line.length - 1]!;
  const closed = Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-9;
  let area2 = 0; // twice the signed area (shoelace)
  for (let i = 0; i < line.length - 1; i++) area2 += line[i]![0] * line[i + 1]![1] - line[i + 1]![0] * line[i]![1];
  // Mean width of a closed outline ≈ 2·area / perimeter; Plastic's thin walls are ~4 px.
  const fold = closed && Math.abs(area2) / total < THIN_WALL_MAX_WIDTH_PX;

  const pointAt = (s: number): Pt => {
    for (let i = 1; i < line.length; i++) {
      if (s <= cum[i]! || i === line.length - 1) {
        const len = cum[i]! - cum[i - 1]!;
        const t = len === 0 ? 0 : Math.min(1, (s - cum[i - 1]!) / len);
        const a = line[i - 1]!;
        const b = line[i]!;
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      }
    }
    return last;
  };
  const far = fold ? pointAt(total / 2) : last;
  const dir = isoProject([far[0], far[1], 0])[0] < isoProject([first[0], first[1], 0])[0] ? -1 : 1;

  const pos = pins.map((p) => {
    let best = { d: Infinity, s: 0 };
    for (let i = 0; i < line.length - 1; i++) {
      const { d, q } = distToSeg(p, line[i]!, line[i + 1]!);
      if (d < best.d) best = { d, s: cum[i]! + Math.hypot(q[0] - line[i]![0], q[1] - line[i]![1]) };
    }
    return dir * (fold ? Math.min(best.s, total - best.s) : best.s);
  });
  const ranks = new Array<number>(pins.length);
  pins
    .map((_, i) => i)
    .sort((a, b) => pos[a]! - pos[b]! || a - b)
    .forEach((pinIdx, rank) => (ranks[pinIdx] = rank));
  return ranks;
}

export function lit(v: string | number | boolean | null): string {
  if (v === null) return 'NULL';
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error(`non-finite number in seed: ${v}`);
    return String(v);
  }
  return `'${v.replaceAll("'", "''")}'`;
}

function insert(table: string, row: Record<string, string | number | boolean | null>): string {
  const cols = Object.keys(row);
  return `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((c) => lit(row[c]!)).join(', ')});`;
}

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]![0];
}

/**
 * Seed-only: deletes and re-inserts this gym's entity rows (never players or ledgers).
 * Re-runnable until the first ascent; then the guard aborts it before anything changes.
 */
/** A wall's floor-zone polygon: at least 3 finite [x, y] pairs, else null. */
export function validZone(z: unknown): Pt[] | null {
  if (!Array.isArray(z) || z.length < 3) return null;
  const ok = z.every(
    (p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]),
  );
  return ok ? (z as Pt[]) : null;
}

const isPt = (p: unknown): p is Pt =>
  Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);

/** Floor outlines: an array of open lines, each at least 2 finite [x, y] pairs, else null. */
export function validFloorLines(l: unknown): Pt[][] | null {
  if (!Array.isArray(l)) return null;
  return l.every((line) => Array.isArray(line) && line.length >= 2 && line.every(isPt)) ? (l as Pt[][]) : null;
}

/** A wall's parts: blocks (3+ points) and ribs (2+ points), at least one part, else null. */
export function validParts(p: unknown): Part[] | null {
  if (!Array.isArray(p) || p.length < 1) return null;
  const ok = p.every((x) => {
    if (typeof x !== 'object' || x === null) return false;
    const part = x as { kind?: unknown; poly?: unknown; line?: unknown };
    if (part.kind === 'block') return Array.isArray(part.poly) && part.poly.length >= 3 && part.poly.every(isPt);
    if (part.kind === 'rib') return Array.isArray(part.line) && part.line.length >= 2 && part.line.every(isPt);
    return false;
  });
  return ok ? (p as Part[]) : null;
}

export function buildSeedSql(snap: Snapshot): string {
  const slug = snap.gym.slug;
  const meta = GYM_META[slug];
  if (!meta) throw new Error(`no GYM_META for gym '${slug}'`);
  const gymId = slug;
  const wallId = (sourceId: string) => `${slug}-w${sourceId}`;
  const gymWalls = `SELECT w.id FROM walls w JOIN gyms g ON g.id = w.gym_id WHERE g.slug = ${lit(slug)}`;

  let floorLinesJson: string | null = null;
  if (snap.floorLines) {
    const f = validFloorLines(snap.floorLines);
    if (!f) throw new Error(`gym ${slug}: invalid floor lines`);
    floorLinesJson = JSON.stringify(f);
  }

  const out: string[] = [
    `-- Generated by tools/import-snapshot.ts from the ${slug} snapshot captured ${snap.gym.capturedAt}. Do not edit.`,
    '-- SEED-ONLY: aborts (CHECK seed_only_no_ascents) if any ascent exists for this gym.',
    `INSERT INTO seed_guard (ascents) SELECT count(*) FROM ascents WHERE gym_id IN (SELECT id FROM gyms WHERE slug = ${lit(slug)});`,
    'DELETE FROM seed_guard;',
    'PRAGMA defer_foreign_keys = on;',
    `DELETE FROM climbs WHERE set_id IN (SELECT id FROM sets WHERE wall_id IN (${gymWalls}));`,
    `DELETE FROM sets WHERE wall_id IN (${gymWalls});`,
    `DELETE FROM walls WHERE gym_id IN (SELECT id FROM gyms WHERE slug = ${lit(slug)});`,
    `DELETE FROM regions WHERE gym_id IN (SELECT id FROM gyms WHERE slug = ${lit(slug)});`,
    `DELETE FROM gyms WHERE slug = ${lit(slug)};`,
    insert('gyms', {
      id: gymId,
      slug,
      name: snap.gym.name,
      source_slug: snap.gym.sourceSlug,
      address: meta.address,
      timezone: meta.timezone,
      lat: meta.lat,
      lng: meta.lng,
      open_hours_json: JSON.stringify(meta.openHours),
      config_json: JSON.stringify(DEFAULT_CONFIG),
      floor_lines_json: floorLinesJson,
    }),
  ];

  // Plastic names can carry stray spaces ("Entryway "): trim them once, here.
  const walls = snap.walls.map((w) => ({ ...w, name: w.name.trim() })).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  const nameOf = new Map(walls.map((w) => [wallId(w.sourceId), w.name]));
  const orderOf = new Map(walls.map((w, i) => [wallId(w.sourceId), i]));

  const groups = regionsFromGeometry(
    walls.map((w) => ({ id: wallId(w.sourceId), polyline: w.polyline })),
    DEFAULT_CONFIG.regionThresholdPx,
  );
  const regionOf = new Map<string, string>();
  for (const ids of groups) {
    const id = `${slug}-r${ids[0]!.slice(`${slug}-w`.length)}`;
    for (const w of ids) regionOf.set(w, id);
    const names = [...ids].sort((a, b) => orderOf.get(a)! - orderOf.get(b)!).map((w) => nameOf.get(w)!);
    out.push(insert('regions', { id, gym_id: gymId, name: names.join(' / '), wall_ids_json: JSON.stringify(ids), override: false }));
  }

  const zoneJson = (w: Snapshot['walls'][number]) => {
    if (!w.zone) return null;
    const z = validZone(w.zone);
    if (!z) throw new Error(`wall ${w.name} (${w.sourceId}): invalid zone polygon`);
    return JSON.stringify(z);
  };

  const partsJson = (w: Snapshot['walls'][number]) => {
    if (!w.parts) return null;
    const p = validParts(w.parts);
    if (!p) throw new Error(`wall ${w.name} (${w.sourceId}): invalid parts`);
    return JSON.stringify(p);
  };

  for (const w of walls) {
    const id = wallId(w.sourceId);
    const climbs = snap.climbs.filter((c) => c.wallSourceId === w.sourceId);
    const ranks = spatialOrder(w.polyline, climbs.map((c) => c.pin));
    const ordered = climbs.map((c, i) => ({ c, rank: ranks[i]! })).sort((a, b) => a.rank - b.rank);
    // Iso pins come back in spatial_index order: iso.pins[i] is the climb with spatial_index i.
    const iso = buildIsoWall(w.polyline, ordered.map((o) => o.c.pin), { height: 40 });
    const setDate = Date.parse(w.setDate);
    const setId = `${slug}-s${climbs.length ? mostCommon(climbs.map((c) => c.wallSetId)) : w.sourceId}`;

    out.push(
      insert('walls', {
        id,
        gym_id: gymId,
        source_id: w.sourceId,
        name: w.name,
        kind: 'boulder',
        polyline_json: JSON.stringify(w.polyline),
        label_at_json: JSON.stringify(w.labelAt),
        zone_json: zoneJson(w),
        parts_json: partsJson(w),
        iso_geometry_json: JSON.stringify(iso),
        region_id: regionOf.get(id)!,
        display_order: orderOf.get(id)!,
      }),
      insert('sets', {
        id: setId,
        wall_id: id,
        source_set_id: setId.slice(`${slug}-s`.length),
        source_set_date: setDate,
        status: 'turf',
        fresh_target: null,
        fresh_progress: 0,
        started_at: setDate,
        ended_at: null,
      }),
    );

    for (const { c, rank } of ordered) {
      const setter = parseGrade(c.grade);
      const consensus = setter === null && c.consensus ? parseGrade(c.consensus) : null;
      out.push(
        insert('climbs', {
          id: `${slug}-c${c.sourceId}`,
          set_id: setId,
          source_id: c.sourceId,
          spatial_index: rank,
          pin_x: c.pin[0],
          pin_y: c.pin[1],
          grade_label: c.grade,
          grade_numeric: setter ?? consensus,
          grade_source: setter !== null ? 'setter' : consensus !== null ? 'consensus' : null,
          hold_color: c.holdColor,
          hold_color2: c.holdColor2,
          set_at: Date.parse(c.setDate),
          style_tags_json: JSON.stringify(tagList(c.tagIds)),
          is_feature: false,
          fa_user_id: null,
          fa_name: null,
          fa_at: null,
          kaya_ascent_total: c.ascentCount ?? null,
          removed_at: c.stripped ? Date.parse(snap.gym.capturedAt) : null,
        }),
      );
    }
  }
  return `${out.join('\n')}\n`;
}
