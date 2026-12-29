// One GymRoom per gym (named by slug): a derived cache of territory state, rebuilt from D1 (spec §5, §7).
// D1's ascents are the truth; this object scores them with the engine, keeps the DTOs in memory and
// in its own storage (so getState survives eviction without a D1 read), and fans diffs out to sockets.
import { DurableObject } from 'cloudflare:workers';
import { DEFAULT_CONFIG, crewMap, latestTierOn, monthOf, scoreLayers, scoreSends, sectionPodium, territorySummary, weekOf, type Ascent, type Climb, type GymConfig, type LayerKey, type LayerState, type ScoredSend, type Tier, type Wall } from '@vekt/engine';
import { CREW_MAX_MEMBERS, InkIdSchema, isCharacterId, type CrewMapDTO, type InkId, type LayerDiff, type LayerStateDTO, type LiveMessage, type SetEvent, type TerritoryState, standingsShown } from '@vekt/shared';
import { claimClimbBounties } from './bounties';
import { tagList } from './db/snapshot';
import { gameOn } from './game';
import type { Env } from './index';
import { HIDDEN_CREW, HIDDEN_NAME, NAME_CHUNK, publicCrewNames, publicPlayers } from './names';
import { currentPlacement, nextPlacement, placementSends } from './placement';

const ALARM_MS = 15 * 60_000;
/** Bump when the saved territory's shape changes (2: areas carry `ranked`; 4: one territory, layers per wall), so old saves rebuild on load. */
const TERRITORY_FORMAT = 4;
const MAX_SOCKETS = 500;
/** Per client address, so one script cannot fill the room. Generous: everyone on the gym's Wi-Fi shares one address. */
const MAX_SOCKETS_PER_IP = 100;
const STANDINGS_SHOWN = 5;
const CREWS_TTL_MS = 60_000;

/** What POST /api/log hands over: the engine's ascent plus its hold. */
type Incoming = Ascent & { holdUntil?: number | null };

type Ctx = {
  gymId: string;
  cfg: GymConfig;
  /** `gyms.timezone`: the zone the month runs in. */
  timeZone: string;
  walls: Wall[];
  regions: Array<{ id: string; name: string; wallIds: string[] }>;
  climbs: Climb[];
  ascents: Map<string, Ascent>;
  turfStartAt: Record<string, number | null>;
};

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The tier of a user's latest send among `sends` (ties on time go to the later in send order), or null if none. */
const latestTier = (sends: ScoredSend[], userId: string): Tier | null =>
  sends.reduce<ScoredSend | null>((l, s) => (s.ascent.userId === userId && (l === null || s.at >= l.at) ? s : l), null)?.tier ?? null;

/** A wall and the climber holding it; `tier` is the holder's latest send tier there (kept for the ledger id). */
export type HeldPiece = { userId: string; wallId: string; tier: Tier };
/**
 * One climber's weekly section-podium pay: `place` and `xp` come from `sectionPodium`. One podium per section;
 * `tier` is the climber's latest send tier on the section's walls, else their placed tier (kept for the ledger id).
 */
export type PodiumPayout = { userId: string; regionId: string; tier: Tier; place: 1 | 2 | 3; xp: number };

/** `rules`: the handicap the layers were scored with, as JSON; absent without one. */
type Meta = { version: number; asOf: number; keys: string[]; lastTick: number; rules?: string };

/** The handicap a room scores with, to tell when it changed. */
const rulesOf = (cfg: GymConfig) => (cfg.handicap ? JSON.stringify(cfg.handicap) : undefined);

const dtoJson = (l: LayerStateDTO) => JSON.stringify(l);

type EventRow = { type: 'held' | 'lost' | 'contested'; layer: LayerStateDTO; userId: string; prevUserId: string | null };

/**
 * What a recompute's diffs mean for the since-last-visit replay: a new holder (`held`) and the old one's
 * loss (`lost`), and, per player in the standings, a layer that just turned CONTESTED.
 */
export function eventRows(diffs: LayerDiff[]): EventRow[] {
  const rows: EventRow[] = [];
  for (const { before, after, flipped } of diffs) {
    const from = before?.holder?.userId ?? null;
    const to = after.holder?.userId ?? null;
    if (flipped) {
      if (to) rows.push({ type: 'held', layer: after, userId: to, prevUserId: from });
      if (from) rows.push({ type: 'lost', layer: after, userId: from, prevUserId: to });
    }
    if (after.contested && !before?.contested) {
      for (const s of after.standings.slice(0, STANDINGS_SHOWN)) rows.push({ type: 'contested', layer: after, userId: s.userId, prevUserId: to });
    }
  }
  return rows;
}

export class GymRoom extends DurableObject<Env> {
  private layers = new Map<string, LayerStateDTO>();
  private meta: Meta | null = null;
  private context: Ctx | null = null;
  private names = new Map<string, string>();
  /** Each cached player's map ink, filled and dropped with `names`: null while their name is hidden. */
  private inks = new Map<string, InkId | null>();
  /** Which cached players are game characters, filled and dropped with `names`. */
  private chars = new Set<string>();
  /** Areas and the gym (one entry), with the display name of each side. Derived from `layers` and the crews. */
  private territory: TerritoryState | null = null;
  /** Set by a recompute that changed `territory`; `announce` sends it on and clears it. */
  private territoryChanged = false;
  /** Crew membership (user -> crew), read from D1 once and kept until the crew routes say it changed. */
  private crews: Map<string, { id: string; name: string; ink: InkId | null }> | null = null;
  /** When `crews` was read: it is treated as cold after CREWS_TTL_MS, in case a crewChanged call was missed. */
  private crewsAt = 0;
  private territoryMonth: string | null = null;
  /** The wall ids and region membership `territory` was built from: a reload that changes them forces a recount. */
  private territoryShape: string | null = null;
  /** Which ascents the last territory build saw: a repeat moves no layer but does move the crew map. */
  private territoryAscents: string | null = null;
  /** Who held each area and gym last (`area:<region>`, `gym:<yyyy-mm>`): a tie stays with them. */
  private prevHolders = new Map<string, string>();
  private ready: Promise<void> | null = null;

  /**
   * The gym slug. `ctx.id.name` may be unset on workerd, so callers pass the slug on each call; it is
   * stored the first time it is known and read back for the alarm and after eviction.
   */
  private slugValue: string | null = null;
  private async bind(slug?: string): Promise<string> {
    if (slug && slug !== this.slugValue) {
      await this.storage.put('slug', slug);
      this.slugValue = slug;
    }
    this.slugValue ??= (await this.storage.get<string>('slug')) ?? (this.ctx as DurableObjectState).id.name ?? null;
    if (!this.slugValue) throw new Error('GymRoom has no gym slug yet');
    return this.slugValue;
  }
  /** One operation at a time: D1 and storage awaits must not interleave across calls. */
  private tail: Promise<unknown> = Promise.resolve();
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.tail.then(fn, fn);
    this.tail = run.catch(() => {});
    return run;
  }
  private get storage() {
    return (this.ctx as DurableObjectState).storage;
  }

  // ---------- load ----------

  /** From storage if it carries a version marker; otherwise rebuild from D1. Runs once per instance. */
  private load(exclude?: Set<string>): Promise<void> {
    this.ready ??= (async () => {
      const meta = await this.storage.get<Meta>('meta');
      if (meta && typeof meta.version === 'number') {
        const rows = await this.storage.list<LayerStateDTO>({ prefix: 'l:' });
        this.layers = new Map([...rows.values()].map((l) => [l.key, l]));
        this.meta = meta;
        this.territory = (await this.storage.get<TerritoryState>('t')) ?? null;
        // Saved names may be stale (a player went private while we slept): refill them from D1, never trust the save.
        try {
          await this.refreshSavedNames();
        } catch (e) {
          // D1 is down: keep serving the saved scores, but fail closed on names (not persisted, so the next fill retries).
          console.error('GymRoom saved-name refresh failed', e);
          this.hideSavedNames();
        }
        this.prevHolders = new Map(Object.entries((await this.storage.get<Record<string, string>>('prev')) ?? {}));
        // A cache from before territory existed, or saved in an older shape (format 3 kept a layer and a
        // territory per tier): build it once, as a baseline. Nobody "took" a wall by the format changing.
        if (!this.territory || (await this.storage.get<number>('tf')) !== TERRITORY_FORMAT) {
          this.territory = null;
          await this.recompute(true, exclude, true);
        }
      } else {
        await this.recompute(true, exclude);
      }
      this.territoryChanged = false; // the first build is the baseline, nothing to announce
      // No alarm where the game is off: nothing there fades, comes off hold or pays.
      if (gameOn(this.env, await this.bind()) && (await this.storage.getAlarm()) === null) await this.storage.setAlarm(Date.now() + ALARM_MS);
    })().catch((e) => {
      this.ready = null; // try again next call
      throw e;
    });
    return this.ready;
  }

  /**
   * Current sets' counting ascents, climbs and walls, from D1.
   * Ascents still under an outlier hold wait out their hold. turfStartAt: fresh → null (excluded);
   * turf → sets.turf_started_at (legacy rows without one fall back to started_at).
   */
  private async loadContext(exclude?: Set<string>): Promise<Ctx> {
    const db = this.env.DB;
    const slug = await this.bind();
    const gym = await db.prepare('SELECT id, config_json, timezone FROM gyms WHERE slug = ?').bind(slug).first<{ id: string; config_json: string; timezone: string }>();
    if (!gym) throw new Error(`unknown gym ${slug}`);
    const cfg: GymConfig = { ...DEFAULT_CONFIG, ...(JSON.parse(gym.config_json) as Partial<GymConfig>) };
    const now = Date.now();
    const [w, rg, s, c, a, ch] = await Promise.all([
      db.prepare('SELECT id, region_id FROM walls WHERE gym_id = ?').bind(gym.id).all<{ id: string; region_id: string | null }>(),
      db.prepare('SELECT id, name, wall_ids_json FROM regions WHERE gym_id = ?').bind(gym.id).all<{ id: string; name: string; wall_ids_json: string }>(),
      db
        .prepare(
          `SELECT s.id, s.status, s.started_at, s.turf_started_at FROM sets s JOIN walls w ON w.id = s.wall_id
           WHERE w.gym_id = ? AND s.status IN ('turf', 'fresh') AND s.ended_at IS NULL`,
        )
        .bind(gym.id)
        .all<{ id: string; status: 'turf' | 'fresh'; started_at: number; turf_started_at: number | null }>(),
      db
        .prepare(
          `SELECT c.id, s.wall_id, c.set_id, c.grade_numeric, c.spatial_index, c.hold_color, c.style_tags_json, c.removed_at
           FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
           WHERE w.gym_id = ? AND s.status IN ('turf', 'fresh') AND s.ended_at IS NULL AND c.grade_numeric IS NOT NULL`,
        )
        .bind(gym.id)
        .all<{ id: string; wall_id: string; set_id: string; grade_numeric: number; spatial_index: number; hold_color: string; style_tags_json: string; removed_at: number | null }>(),
      db
        .prepare(
          // CROSS JOIN keeps this order: the gym's live sets first, then their ascents, never every ascent the gym has had.
          `SELECT a.id, a.user_id, a.climb_id, a.wall_id, a.set_id, a.tier_at_send, a.level_at_send, a.tries_before, a.is_flash, a.is_repeat, a.effective_at
           FROM walls w CROSS JOIN sets s ON s.wall_id = w.id CROSS JOIN ascents a ON a.set_id = s.id
           WHERE w.gym_id = ?1 AND a.gym_id = ?1 AND s.status IN ('turf', 'fresh') AND s.ended_at IS NULL
             AND a.counts_for_territory = 1 AND (a.hold_until IS NULL OR a.hold_until <= ?2)`,
        )
        .bind(gym.id, now)
        .all<{ id: string; user_id: string; climb_id: string; wall_id: string; set_id: string; tier_at_send: Tier; level_at_send: number | null; tries_before: number | null; is_flash: number; is_repeat: number; effective_at: number }>(),
      // Game characters' sends, read only when the gym has them on; same live-set filter as the ascents.
      cfg.characters
        ? db
            .prepare(
              `SELECT c.id, c.character_id, c.climb_id, c.wall_id, c.set_id, c.tier, c.effective_at
               FROM character_sends c JOIN sets s ON s.id = c.set_id
               WHERE c.gym_id = ? AND s.status IN ('turf', 'fresh') AND s.ended_at IS NULL`,
            )
            .bind(gym.id)
            .all<{ id: string; character_id: string; climb_id: string; wall_id: string; set_id: string; tier: Tier; effective_at: number }>()
        : Promise.resolve({ results: [] as never[] }),
    ]);
    return {
      gymId: gym.id,
      cfg,
      timeZone: gym.timezone,
      walls: w.results.map((r) => ({ id: r.id, regionId: r.region_id })),
      regions: rg.results.map((r) => ({ id: r.id, name: r.name, wallIds: JSON.parse(r.wall_ids_json) as string[] })),
      climbs: c.results.map((r) => ({
        id: r.id,
        wallId: r.wall_id,
        setId: r.set_id,
        grade: r.grade_numeric,
        spatialIndex: r.spatial_index,
        holdColor: r.hold_color,
        styleTags: tagList(JSON.parse(r.style_tags_json)),
        ...(r.removed_at === null ? {} : { removed: true }),
      })),
      ascents: new Map<string, Ascent>([
        ...a.results.filter((r) => !exclude?.has(r.id)).map((r): [string, Ascent] => [
          r.id,
          {
            id: r.id,
            userId: r.user_id,
            climbId: r.climb_id,
            wallId: r.wall_id,
            setId: r.set_id,
            tierAtSend: r.tier_at_send,
            levelAtSend: r.level_at_send,
            triesBefore: r.tries_before,
            isFlash: r.is_flash === 1,
            isRepeat: r.is_repeat === 1,
            effectiveAt: r.effective_at,
            countsForTerritory: true,
          },
        ]),
        // The prefix keeps a character's send from ever sharing a key with a real ascent.
        ...ch.results.map((r): [string, Ascent] => [
          `char:${r.id}`,
          {
            id: `char:${r.id}`,
            userId: r.character_id,
            climbId: r.climb_id,
            wallId: r.wall_id,
            setId: r.set_id,
            tierAtSend: r.tier,
            isFlash: false,
            isRepeat: false,
            effectiveAt: r.effective_at,
            countsForTerritory: true,
          },
        ]),
      ]),
      turfStartAt: Object.fromEntries(s.results.map((r) => [r.id, r.status === 'fresh' ? null : (r.turf_started_at ?? r.started_at)])),
    };
  }

  // ---------- scoring ----------

  private async fillNames(ids: string[]) {
    const missing = [...new Set(ids)].filter((id) => !this.names.has(id));
    for (let i = 0; i < missing.length; i += NAME_CHUNK) {
      const chunk = missing.slice(i, i + NAME_CHUNK);
      for (const [id, p] of await publicPlayers(this.env.DB, chunk)) {
        this.names.set(id, p.name);
        this.inks.set(id, p.ink);
        if (p.character) this.chars.add(id);
      }
    }
  }

  /** Every user id a layer shows by name: its holder and the shown standings. */
  private static shownIds(l: LayerStateDTO): string[] {
    return [...(l.holder ? [l.holder.userId] : []), ...l.standings.map((s) => s.userId)];
  }

  /** `{ character: true }` for a game character, so the label travels with every name that shows one. */
  private charFlag(id: string) {
    return this.chars.has(id) ? { character: true as const } : {};
  }

  /** `l` with the names in `this.names` and inks in `this.inks`; the same object when nothing in it changes. */
  private withNames(l: LayerStateDTO): LayerStateDTO {
    const name = (id: string, was: string) => this.names.get(id) ?? was;
    // `has`, not `??`: a cached null (hidden) must replace the old ink, not fall back to it.
    const ink = (id: string, was: InkId | null | undefined) => (this.inks.has(id) ? this.inks.get(id)! : was);
    const holder = l.holder
      ? { ...l.holder, displayName: name(l.holder.userId, l.holder.displayName), ink: ink(l.holder.userId, l.holder.ink), ...this.charFlag(l.holder.userId) }
      : null;
    const standings = l.standings.map((s) => ({ ...s, displayName: name(s.userId, s.displayName), ink: ink(s.userId, s.ink), ...this.charFlag(s.userId) }));
    const next = { ...l, holder, standings };
    return dtoJson(next) === dtoJson(l) ? l : next;
  }

  /** Fail closed: every shown name in memory becomes the hidden one, with no ink. Nothing is saved; `names` and `inks` stay empty. */
  private hideSavedNames() {
    this.names.clear();
    this.inks.clear();
    this.chars.clear();
    // A game character keeps its label even here (the name is hidden, the fact is not).
    const flag = (id: string) => (isCharacterId(id) ? { character: true as const } : {});
    for (const [k, l] of this.layers) {
      this.layers.set(k, {
        ...l,
        holder: l.holder ? { ...l.holder, displayName: HIDDEN_NAME, ink: null, ...flag(l.holder.userId) } : null,
        standings: l.standings.map((s) => ({ ...s, displayName: HIDDEN_NAME, ink: null, ...flag(s.userId) })),
      });
    }
    if (!this.territory) return;
    const sides = Object.fromEntries(
      Object.entries(this.territory.sides).map(([id, v]) => [id, { ...v, name: v.crew ? HIDDEN_CREW : HIDDEN_NAME, ink: null }]),
    );
    const crewMap = this.territory.crewMap && {
      ...this.territory.crewMap,
      sections: this.territory.crewMap.sections.map((sec) => ({ ...sec, contributions: sec.contributions.map((c) => ({ ...c, displayName: HIDDEN_NAME })) })),
    };
    this.territory = { ...this.territory, sides, ...(crewMap && { crewMap }) };
  }

  /** After a load from storage: the saved layers' names and inks are re-read through publicPlayers and the layers corrected. */
  private async refreshSavedNames() {
    const ids = [...this.layers.values()].flatMap((l) => GymRoom.shownIds(l));
    this.names.clear();
    this.inks.clear();
    this.chars.clear();
    await this.fillNames(ids);
    const fixed = [...this.layers].map(([k, l]) => [k, this.withNames(l)] as const);
    const changed = fixed.filter(([k, l]) => l !== this.layers.get(k));
    for (const [k, l] of changed) this.layers.set(k, l);
    if (changed.length) await this.storage.put(Object.fromEntries(changed.map(([k, l]) => [`l:${k}`, l])));
    if (!this.territory) return;
    const sideIds = Object.entries(this.territory.sides);
    const crewNames = await publicCrewNames(this.env.DB, sideIds.filter(([, v]) => v.crew).map(([id]) => id));
    const crewMap = this.territory.crewMap;
    await this.fillNames([...sideIds.filter(([, v]) => !v.crew).map(([id]) => id), ...(crewMap?.sections.flatMap((sec) => sec.contributions.map((c) => c.userId)) ?? [])]);
    // A crew's ink is not re-read here: it only moves with a recompute (forgetNames drops the cached crews for it).
    const sides: TerritoryState['sides'] = Object.fromEntries(
      sideIds.map(([id, v]) => [
        id,
        v.crew
          ? { ...v, name: crewNames.get(id) ?? v.name, ...(crewNames.get(id) === HIDDEN_CREW && { ink: null }) }
          : { ...v, name: this.names.get(id) ?? '', ink: this.inks.get(id) ?? null, ...this.charFlag(id) },
      ]),
    );
    const fixedMap = crewMap && {
      ...crewMap,
      sections: crewMap.sections.map((sec) => ({ ...sec, contributions: sec.contributions.map((c) => ({ ...c, displayName: this.names.get(c.userId) ?? '' })) })),
    };
    if (JSON.stringify([sides, fixedMap]) === JSON.stringify([this.territory.sides, crewMap])) return;
    this.territory = { ...this.territory, sides, ...(fixedMap && { crewMap: fixedMap }) };
    await this.storage.put('t', this.territory);
  }

  private toDto(l: LayerState, shown: number): LayerStateDTO {
    const name = (id: string) => this.names.get(id) ?? '';
    const ink = (id: string) => this.inks.get(id) ?? null;
    const holder = l.holder ? { userId: l.holder, displayName: name(l.holder), ink: ink(l.holder), ...this.charFlag(l.holder) } : null;
    return {
      key: l.key,
      unit: l.unit,
      unitKind: 'wall',
      holder,
      heldPct: Math.round(l.heldPct * 1000) / 1000,
      contested: l.contested,
      fading: l.fading,
      standings: l.standings
        .slice(0, shown)
        .map((s) => ({ userId: s.userId, displayName: name(s.userId), live: Math.round(s.live * 10) / 10, ...(s.best && { best: s.best }), ink: ink(s.userId), ...this.charFlag(s.userId) })),
    };
  }

  /** Crew membership (user -> crew), fresh from D1. Crews span gyms: a crew founded elsewhere counts here. */
  private async readCrews(): Promise<Map<string, { id: string; name: string; ink: InkId | null }>> {
    const { results } = await this.env.DB
      .prepare('SELECT m.user_id, c.id AS crew_id, c.name, c.ink FROM crew_members m JOIN crews c ON c.id = m.crew_id')
      .all<{ user_id: string; crew_id: string; name: string; ink: string | null }>();
    return new Map(results.map((m) => [m.user_id, { id: m.crew_id, name: m.name, ink: InkIdSchema.safeParse(m.ink).data ?? null }]));
  }

  /** Areas and the gym, from the layers just scored. Crewless players are sides of one. */
  private async computeTerritory(scored: Map<LayerKey, LayerState>, x: Ctx, now: number): Promise<{ state: TerritoryState; prev: Map<string, string> }> {
    if (this.crews && now - this.crewsAt >= CREWS_TTL_MS) this.crews = null;
    if (!this.crews) {
      this.crewsAt = now;
      this.crews = await this.readCrews();
    }
    const crewOf = this.crews;
    const sideOf = (userId: string) => crewOf.get(userId)?.id ?? userId;
    const month = monthOf(now, x.timeZone);
    const layers = [...scored.values()];
    const prev = new Map(this.prevHolders);
    const t = territorySummary({ layers, walls: x.walls, regions: x.regions, sideOf, prev: this.prevHolders, month: month.key, monthEndsAt: month.endsAt });
    const sends = scoreSends({ ascents: [...x.ascents.values()].filter((a) => a.effectiveAt <= now), climbs: x.climbs, cfg: x.cfg, turfStartAt: x.turfStartAt });
    const cm = crewMap({ sends, layers: scored, walls: x.walls, regions: x.regions, sideOf, prev: this.prevHolders, cfg: x.cfg, now, timeZone: x.timeZone, month: month.key, monthEndsAt: month.endsAt });
    const sideIds = new Set<string>();
    for (const sec of cm.sections) {
      if (sec.holder) prev.set(`crew:${sec.regionId}`, sec.holder);
      for (const st of sec.standings.slice(0, STANDINGS_SHOWN)) sideIds.add(st.side);
      if (sec.holder) sideIds.add(sec.holder);
      if (sec.challenger) sideIds.add(sec.challenger);
    }
    if (cm.gym.holder) prev.set(`crewgym:${month.key}`, cm.gym.holder);
    for (const id of Object.keys(cm.gym.counts)) sideIds.add(id);
    for (const a of t.areas) {
      if (a.holder) prev.set(`area:${a.regionId}`, a.holder);
      for (const id of Object.keys(a.counts)) sideIds.add(id);
    }
    if (t.gym.holder) prev.set(`gym:${month.key}`, t.gym.holder);
    for (const id of Object.keys(t.gym.counts)) sideIds.add(id);
    const crewNames = await publicCrewNames(this.env.DB, [...new Set([...crewOf.values()].map((c) => c.id))]);
    const crewInks = new Map([...crewOf.values()].map((c) => [c.id, c.ink]));
    // Per side, for the sides shown: one big crew must not crowd the others out of the member list.
    const topContributions = cm.sections.map((sec) => {
      const shown = new Set(sec.standings.slice(0, STANDINGS_SHOWN).map((st) => st.side));
      const taken = new Map<string, number>();
      return sec.contributions.filter((c) => {
        if (!shown.has(c.side)) return false;
        const n = taken.get(c.side) ?? 0;
        taken.set(c.side, n + 1);
        return n < CREW_MAX_MEMBERS;
      });
    });
    await this.fillNames([...[...sideIds].filter((id) => !crewNames.has(id)), ...topContributions.flatMap((cs) => cs.map((c) => c.userId))]);
    const sides: TerritoryState['sides'] = {};
    for (const id of [...sideIds].sort()) {
      const crew = crewNames.get(id);
      sides[id] =
        crew !== undefined
          ? { name: crew, crew: true, ink: crew === HIDDEN_CREW ? null : (crewInks.get(id) ?? null) }
          : { name: this.names.get(id) ?? '', crew: false, ink: this.inks.get(id) ?? null, ...this.charFlag(id) };
    }
    const round = (n: number) => Math.round(n * 10) / 10;
    const regionNames = new Map(x.regions.map((r) => [r.id, r.name]));
    const crewMapDto: CrewMapDTO = {
      sections: cm.sections.map((sec, i) => ({
        regionId: sec.regionId,
        name: regionNames.get(sec.regionId) ?? '',
        holder: sec.holder,
        contested: sec.contested,
        challenger: sec.challenger,
        standings: sec.standings.slice(0, STANDINGS_SHOWN).map((st) => ({ ...st, raw: round(st.raw), repeat: round(st.repeat), adjusted: round(st.adjusted) })),
        contributions: topContributions[i]!.map((c) => ({ userId: c.userId, side: c.side, displayName: this.names.get(c.userId) ?? '', points: round(c.points) })),
      })),
      gym: cm.gym,
    };
    this.territoryMonth = month.key;
    return { state: { territory: [t], sides, crewMap: crewMapDto, timeZone: month.zone }, prev };
  }

  /**
   * Score the in-memory context (reloading it from D1 when `reload`), persist, and return what changed.
   * `baseline`: a rebuild that records no replay events, like the first build.
   */
  private async recompute(reload: boolean, exclude?: Set<string>, baseline = false): Promise<LayerDiff[]> {
    if (reload || !this.context) this.context = await this.loadContext(exclude);
    const x = this.context;
    const now = Date.now();
    if (this.crews && now - this.crewsAt >= CREWS_TTL_MS) this.crews = null; // expired: cold, so the recount below isn't skipped
    const scored = scoreLayers({ ascents: [...x.ascents.values()], climbs: x.climbs, walls: x.walls, cfg: x.cfg, now, turfStartAt: x.turfStartAt });
    const shown = standingsShown(Boolean(x.cfg.handicap));
    await this.fillNames([...scored.values()].flatMap((l) => l.standings.slice(0, shown).map((s) => s.userId)));
    const next = new Map([...scored.values()].map((l) => [l.key as string, this.toDto(l, shown)]));

    const diffs: LayerDiff[] = [];
    for (const [key, after] of next) {
      const before = this.layers.get(key) ?? null;
      if (before && dtoJson(before) === dtoJson(after)) continue;
      diffs.push({ key, before, after, flipped: (before?.holder?.userId ?? null) !== (after.holder?.userId ?? null) });
    }
    const removed = [...this.layers.keys()].filter((k) => !next.has(k));
    const first = this.meta === null;
    // Scoring switched to or from the handicap, or its values changed: holders may move, but nobody took anything, so no wall counts as flipped.
    const rules = rulesOf(x.cfg);
    const newRules = !first && this.meta!.rules !== rules;
    // The summary only moves with the layers, the crews or the month: skip it when none of them did.
    if (this.territoryMonth !== monthOf(now, x.timeZone).key) this.crews = null; // a new month starts from a fresh read
    // A wall added without ascents, or a region regrouped, moves the area counts without touching any layer.
    const shape = JSON.stringify([x.walls.map((w) => w.id).sort(), x.regions.map((r) => [r.id, [...r.wallIds].sort()]).sort()]);
    const ascentsKey = `${x.ascents.size}:${[...x.ascents.values()].reduce((m, a) => Math.max(m, a.effectiveAt), 0)}`;
    const stale =
      !this.territory || !this.crews || diffs.length > 0 || removed.length > 0 || this.territoryMonth !== monthOf(now, x.timeZone).key || this.territoryShape !== shape || this.territoryAscents !== ascentsKey;
    if (stale) {
      this.territoryShape = shape;
      this.territoryAscents = ascentsKey;
      const t = await this.computeTerritory(scored, x, now);
      if (JSON.stringify(t.state) !== JSON.stringify(this.territory)) {
        await this.storage.put({ t: t.state, tf: TERRITORY_FORMAT, prev: Object.fromEntries(t.prev) });
        this.territory = t.state;
        this.territoryChanged = true;
      }
      this.prevHolders = t.prev;
    }
    // The first build only establishes the baseline: nobody "took" a layer by the cache warming up.
    if (diffs.length || removed.length || first || newRules) {
      const meta: Meta = { version: (this.meta?.version ?? 0) + 1, asOf: now, keys: [...next.keys()], lastTick: this.meta?.lastTick ?? now, ...(rules && { rules }) };
      await this.persist(next, removed, meta);
      this.layers = next;
      this.meta = meta;
      // After persist: a failed persist leaves the old layers in place, so the retry diffs (and records)
      // the same changes again. Recording first would write them twice into the append-only history.
      if (!first && !baseline && !newRules) await this.recordEvents(diffs, x, now);
    } else if (this.meta) {
      this.meta = { ...this.meta, asOf: now };
    }
    return newRules ? diffs.map((d) => ({ ...d, flipped: false })) : diffs;
  }

  /**
   * Replay history, best effort: a failed write is logged and never fails the recompute (or /api/log).
   * Each row's `tier` is the row's player's latest send tier on the wall, else their placed tier, else BASE.
   */
  private async recordEvents(diffs: LayerDiff[], x: Ctx, at: number) {
    const rows = eventRows(diffs);
    if (rows.length === 0) return;
    try {
      const sends = scoreSends({ ascents: [...x.ascents.values()].filter((a) => a.effectiveAt <= at), climbs: x.climbs, cfg: x.cfg, turfStartAt: x.turfStartAt });
      // A player purged since (purge.ts rebuilds right after) is left out: no row of theirs, and no "by" naming them.
      const insert = this.env.DB.prepare(
        `INSERT INTO layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
         SELECT ?1, ?2, ?3, ?4, ?5, COALESCE(?6, (SELECT tier FROM player_tiers WHERE user_id = ?8 AND gym_id = ?2), 'BASE'),
                ?7, ?8, (SELECT id FROM players WHERE id = ?9), ?10
         WHERE EXISTS (SELECT 1 FROM players WHERE id = ?8)`,
      );
      await this.env.DB.batch(
        rows.map((r) =>
          insert.bind(
            crypto.randomUUID(), x.gymId, r.layer.key, r.layer.unit, r.layer.unitKind, latestTierOn(sends, r.userId, r.layer.unit),
            r.type, r.userId, r.prevUserId, at,
          ),
        ),
      );
    } catch (e) {
      console.error('GymRoom layer_events write failed', e);
    }
  }

  /** Storage first, memory second. Layers are separate keys: a value is capped at 128 KiB. */
  private async persist(next: Map<string, LayerStateDTO>, removed: string[], meta: Meta) {
    const entries = [...next].map(([k, v]) => [`l:${k}`, v] as const);
    for (let i = 0; i < entries.length; i += 100) await this.storage.put(Object.fromEntries(entries.slice(i, i + 100)));
    for (let i = 0; i < removed.length; i += 100) await this.storage.delete(removed.slice(i, i + 100).map((k) => `l:${k}`));
    await this.storage.put('meta', meta);
  }

  private broadcast(msg: LiveMessage) {
    const text = JSON.stringify(msg);
    for (const ws of (this.ctx as DurableObjectState).getWebSockets()) {
      try {
        ws.send(text);
      } catch {
        /* a dead socket is closed by the runtime */
      }
    }
  }

  /** What a recompute changed, to every socket: layer diffs, then the new area and gym summary. */
  private announce(diffs: LayerDiff[]) {
    if (diffs.length) this.broadcast({ type: 'diff', diffs });
    if (this.territoryChanged && this.territory) this.broadcast({ type: 'territory', ...this.territory });
    this.territoryChanged = false;
  }

  private snapshot(): LiveMessage & { type: 'snapshot' } {
    return { type: 'snapshot', layers: [...this.layers.values()], asOf: this.meta?.asOf ?? Date.now(), ...this.territory };
  }

  // ---------- RPC ----------

  /** New ledger rows from POST /api/log. Held ones are skipped here; the alarm picks them up when the hold ends. */
  applyAscents(ascents: Incoming[], slug?: string): Promise<LayerDiff[]> {
    return this.serial(() => this.doApply(ascents, slug));
  }
  private async doApply(ascents: Incoming[], slug?: string): Promise<LayerDiff[]> {
    await this.bind(slug);
    // On a cold start with nothing stored, the first build leaves these rows out (they are already in
    // D1), so the diff below shows what they changed.
    await this.load(new Set(ascents.map((a) => a.id)));
    const now = Date.now();
    const counting = ascents.filter((a) => a.countsForTerritory && (a.holdUntil == null || a.holdUntil <= now));
    // An unknown climb means the set changed since the context loaded: reload.
    const known = this.context && counting.every((a) => this.context!.climbs.some((c) => c.id === a.climbId));
    if (!known) {
      // Without these rows first: if the scoring changed since the layers were saved, that settles before the sends count,
      // so a wall they take is still theirs.
      this.context = await this.loadContext(new Set(ascents.map((a) => a.id)));
      if (this.meta?.rules !== rulesOf(this.context.cfg)) this.announce(await this.recompute(false));
    }
    for (const a of counting) this.context!.ascents.set(a.id, a);
    const diffs = await this.recompute(false);
    this.announce(diffs);
    return diffs;
  }

  getState(slug?: string): Promise<{ layers: LayerStateDTO[]; asOf: number; version: number } & Partial<TerritoryState>> {
    return this.serial(async () => {
      await this.bind(slug);
      await this.load();
      return {
        layers: [...this.layers.values()],
        asOf: this.meta?.asOf ?? Date.now(),
        version: this.meta?.version ?? 0,
        ...this.territory,
      };
    });
  }

  /**
   * Who is paid for the section podiums of the week [weekStart, endsAt): climbers ranked per section, every
   * tier together, by the points of their first sends that week, fade counted at `endsAt` (sends from then on are left out).
   * Crews are not read. Reads only: it does not touch the cached state, storage or the sockets. Only sets
   * live now are seen.
   */
  podiumAt(weekStart: number, endsAt: number, slug?: string): Promise<PodiumPayout[]> {
    return this.serial(async () => {
      await this.bind(slug);
      await this.load();
      const { x, sends: all, scored } = await this.standingsAt(endsAt);
      // A game character is never ranked or paid, so its sends leave the podium count (the fade still sees them).
      const sends = all.filter((s) => !isCharacterId(s.ascent.userId));
      const placed = await this.placedTiers(x.gymId);
      const out = sectionPodium({ sends, layers: scored, regions: x.regions, weekStart, endsAt }).map(({ regionId, userId, place, xp }): PodiumPayout => {
        const walls = new Set(x.regions.find((r) => r.id === regionId)?.wallIds);
        const tier = latestTier(sends.filter((s) => walls.has(s.wallId)), userId) ?? placed(userId);
        return { userId, regionId, tier, place, xp };
      });
      return out.sort((a, b) => cmp(a.regionId, b.regionId) || a.place - b.place || cmp(a.userId, b.userId));
    });
  }

  /**
   * Who is paid for the hold bounties of the week [weekStart, endsAt): whoever held each wall at `endsAt`,
   * whatever the bounty's tier (same scoring as podiumAt: later sends left out, fade counted at `endsAt`). A crew
   * holder pays each member who sent on that wall, at any tier, during the week; a solo holder is paid if they did.
   * Reads only. The holder is the layer's own winner.
   */
  holdBountiesAt(
    weekStart: number,
    endsAt: number,
    holds: Array<{ bountyId: string; wallId: string; tier: Tier }>,
    slug?: string,
  ): Promise<Array<{ bountyId: string; userId: string }>> {
    return this.serial(async () => {
      await this.bind(slug);
      await this.load();
      const { x, ascents, scored, crewOf, sideOf } = await this.standingsAt(endsAt);
      const layerOf = new Map([...scored.values()].map((l) => [l.unit, l]));
      const out: Array<{ bountyId: string; userId: string }> = [];
      for (const h of holds) {
        const holder = layerOf.get(h.wallId)?.holder;
        if (!holder || isCharacterId(holder)) continue; // a game character's hold pays nobody
        const sent = new Set(
          ascents.filter((a) => a.wallId === h.wallId && a.effectiveAt >= weekStart).map((a) => a.userId),
        );
        for (const userId of GymRoom.membersOf(sideOf(holder), crewOf)) {
          if (sent.has(userId)) out.push({ bountyId: h.bountyId, userId });
        }
      }
      return out.sort((a, b) => cmp(a.bountyId, b.bountyId) || cmp(a.userId, b.userId));
    });
  }

  /**
   * Every wall a real climber held when the week closed at `endsAt`, one row per wall: what the weekly hold pay
   * reads. A game character's wall pays nobody. Reads only; only sets live now are seen.
   */
  heldAt(endsAt: number, slug?: string): Promise<HeldPiece[]> {
    return this.serial(async () => {
      await this.bind(slug);
      await this.load();
      const { x, sends, scored } = await this.standingsAt(endsAt);
      const placed = await this.placedTiers(x.gymId);
      return [...scored.values()]
        .filter((l) => l.holder && !isCharacterId(l.holder))
        .map((l) => ({ userId: l.holder!, wallId: l.unit, tier: latestTierOn(sends, l.holder!, l.unit) ?? placed(l.holder!) }))
        .sort((a, b) => cmp(a.wallId, b.wallId));
    });
  }

  /** The week's scoring as at `endsAt`, shared by the payout reads: sends from then on are left out. */
  private async standingsAt(endsAt: number) {
    const x = await this.loadContext();
    const ascents = [...x.ascents.values()].filter((a) => a.effectiveAt < endsAt);
    const scored = scoreLayers({ ascents, climbs: x.climbs, walls: x.walls, cfg: x.cfg, now: endsAt, turfStartAt: x.turfStartAt });
    const sends = scoreSends({ ascents, climbs: x.climbs, cfg: x.cfg, turfStartAt: x.turfStartAt });
    const crewOf = await this.readCrews();
    const sideOf = (userId: string) => crewOf.get(userId)?.id ?? userId;
    return { x, ascents, sends, scored, crewOf, sideOf };
  }

  /** Each player's placed tier at this gym (`player_tiers`), BASE for one never placed: the fallback for a payout's tier. */
  private async placedTiers(gymId: string): Promise<(userId: string) => Tier> {
    const { results } = await this.env.DB.prepare('SELECT user_id, tier FROM player_tiers WHERE gym_id = ?').bind(gymId).all<{ user_id: string; tier: Tier }>();
    const tiers = new Map(results.map((r) => [r.user_id, r.tier]));
    return (userId) => tiers.get(userId) ?? 'BASE';
  }

  /** A crew side is each of its members; a crewless side is its one player. */
  private static membersOf(side: string, crewOf: Map<string, { id: string }>): string[] {
    const members = [...crewOf].filter(([, c]) => c.id === side).map(([u]) => u);
    return members.length ? members : [side];
  }

  /** A crew was made, joined or left: forget the cached membership and recount. */
  crewChanged(slug?: string): Promise<void> {
    return this.serial(async () => {
      await this.bind(slug);
      await this.load();
      this.crews = null;
      this.announce(await this.recompute(false));
    });
  }

  /**
   * These players' visibility or ink changed (private, deleted, held, back, or a new ink): drop their cached
   * names and inks, read them again through publicPlayers, and re-send what shows them: the changed layers as a diff, then the territory.
   */
  forgetNames(userIds: string[], slug?: string): Promise<void> {
    return this.serial(async () => {
      await this.bind(slug);
      await this.load();
      const ids = new Set(userIds);
      for (const id of ids) {
        this.names.delete(id);
        this.inks.delete(id);
        this.chars.delete(id);
      }
      await this.fillNames([...ids]);
      const diffs: LayerDiff[] = [];
      const changed: Array<[string, LayerStateDTO]> = [];
      for (const [key, before] of this.layers) {
        if (!GymRoom.shownIds(before).some((id) => ids.has(id))) continue;
        const after = this.withNames(before);
        if (after === before) continue;
        changed.push([key, after]);
        diffs.push({ key, before, after, flipped: false });
      }
      for (const [key, after] of changed) this.layers.set(key, after);
      if (changed.length) await this.storage.put(Object.fromEntries(changed.map(([k, l]) => [`l:${k}`, l])));
      if (this.territory) {
        const sides = { ...this.territory.sides };
        let moved = false;
        for (const id of ids) {
          const side = sides[id];
          if (!side || side.crew) continue;
          const name = this.names.get(id) ?? '';
          const ink = this.inks.get(id) ?? null;
          if (side.name !== name || (side.ink ?? null) !== ink) {
            sides[id] = { ...side, name, ink, ...this.charFlag(id) };
            moved = true;
          }
        }
        // A crew's contributors show under the same names.
        const crewMap = this.territory.crewMap && {
          ...this.territory.crewMap,
          sections: this.territory.crewMap.sections.map((sec) => ({
            ...sec,
            contributions: sec.contributions.map((c) => (ids.has(c.userId) ? { ...c, displayName: this.names.get(c.userId) ?? '' } : c)),
          })),
        };
        if (crewMap && JSON.stringify(crewMap) !== JSON.stringify(this.territory.crewMap)) moved = true;
        if (moved) {
          this.territory = { ...this.territory, sides, ...(crewMap && { crewMap }) };
          await this.storage.put('t', this.territory);
          this.territoryChanged = true;
        }
      }
      // A crew ink lives in the cached crews: when a member is named, read the crews again and recount.
      if (this.crews && [...ids].some((id) => this.crews!.has(id))) {
        this.crews = null;
        diffs.push(...(await this.recompute(false)));
      }
      this.announce(diffs);
    });
  }

  /** Throw the cache away and rebuild it from D1. */
  rebuild(slug?: string): Promise<LayerDiff[]> {
    return this.serial(async () => {
      await this.bind(slug);
      await this.load();
      this.crews = null;
      const diffs = await this.recompute(true);
      this.announce(diffs);
      return diffs;
    });
  }

  onSetEvent(e: SetEvent, slug?: string): Promise<void> {
    return this.serial(async () => {
      await this.bind(slug);
      await this.load();
      // A set put back as it was took nothing from anyone: no replay events and no "took the wall" for its holders.
      const restored = e.type === 'restored';
      const diffs = await this.recompute(true, undefined, restored);
      this.broadcast({ type: 'set', event: e });
      this.announce(restored ? [] : diffs);
    });
  }

  // ---------- time ----------

  /**
   * Every 15 minutes: fade is time-based and held sends come due. Players whose hold just ended get
   * their placement recomputed (the same helpers as /api/log), then the layers are reloaded and diffed.
   */
  alarm(): Promise<void> {
    return this.serial(async () => {
      // The game was turned off since this was armed: let it lapse (a room loaded with the game back on arms it again).
      if (!gameOn(this.env, await this.bind())) return;
      return this.doAlarm();
    });
  }
  private async doAlarm(): Promise<void> {
    try {
      await this.bind();
      await this.load();
      const db = this.env.DB;
      const now = Date.now();
      const since = this.meta?.lastTick ?? now - ALARM_MS;
      // A room woken from storage has no context yet: load it once here and score from it below, not again.
      const fresh = !this.context;
      const ctx = (this.context ??= await this.loadContext());
      const { results: due } = await db
        .prepare(
          `SELECT DISTINCT user_id FROM ascents
           WHERE gym_id = ? AND counts_for_territory = 1 AND hold_until IS NOT NULL AND hold_until > ? AND hold_until <= ?`,
        )
        .bind(ctx.gymId, since, now)
        .all<{ user_id: string }>();
      for (const { user_id } of due) {
        const prev = await currentPlacement(db, user_id, ctx.gymId);
        const next = nextPlacement(await placementSends(db, user_id, ctx.gymId, now, ctx.cfg), prev, now, ctx.cfg);
        await db
          .prepare(
            `INSERT INTO player_tiers (user_id, gym_id, tier, provisional, promoted_at) VALUES (?, ?, ?, ?, ?)
             ON CONFLICT (user_id, gym_id) DO UPDATE SET
               tier = excluded.tier, provisional = excluded.provisional, promoted_at = excluded.promoted_at`,
          )
          .bind(user_id, ctx.gymId, next.tier, next.provisional ? 1 : 0, next.promotedAt)
          .run();
      }
      await this.claimReleasedBounties(ctx.gymId, ctx.cfg, ctx.timeZone, since, now);
      const diffs = await this.recompute(!fresh);
      if (this.meta) {
        this.meta = { ...this.meta, lastTick: now };
        await this.storage.put('meta', this.meta);
      }
      this.announce(diffs);
    } finally {
      await this.storage.setAlarm(Date.now() + ALARM_MS);
    }
  }

  /**
   * Climb bounties for counting first sends whose outlier hold cleared in (since, now]; stamped at the send's own time,
   * unless that league week has already ended: then at `now`, so the XP lands in a week that still counts.
   */
  private async claimReleasedBounties(gymId: string, cfg: GymConfig, timeZone: string, since: number, now: number): Promise<void> {
    const db = this.env.DB;
    try {
      const { results } = await db
        .prepare(
          `SELECT id, client_id, user_id, climb_id, tier_at_send, effective_at, logged_at FROM ascents
           WHERE gym_id = ? AND counts_for_territory = 1 AND is_repeat = 0 AND hold_until > ? AND hold_until <= ?
           ORDER BY hold_until, rowid`,
        )
        .bind(gymId, since, now)
        .all<{ id: string; client_id: string; user_id: string; climb_id: string; tier_at_send: Tier; effective_at: number; logged_at: number }>();
      for (const a of results) {
        const send = { ascentId: a.id, clientId: a.client_id, userId: a.user_id, climbId: a.climb_id, tierAtSend: a.tier_at_send, effectiveAt: a.effective_at };
        const at = weekOf(a.logged_at, timeZone).start === weekOf(now, timeZone).start ? a.logged_at : now;
        await claimClimbBounties(db, gymId, [send], at, cfg);
      }
    } catch (e) {
      console.error('claimReleasedBounties failed', e);
    }
  }

  // ---------- WebSocket (hibernation API) ----------

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    const state = this.ctx as DurableObjectState;
    const ip = req.headers.get('x-client-ip');
    const tags = ip ? [`ip:${ip}`] : [];
    const full = () =>
      state.getWebSockets().length >= MAX_SOCKETS || (!!ip && state.getWebSockets(tags[0]).length >= MAX_SOCKETS_PER_IP);
    if (full()) return new Response('too many connections', { status: 503 });
    const snapshot = await this.serial(async () => {
      await this.bind(req.headers.get('x-gym-slug') ?? undefined);
      await this.load();
      return JSON.stringify(this.snapshot());
    });
    // Again with no await before the accept: upgrades that arrive while a cold room loads all passed the check above.
    if (full()) return new Response('too many connections', { status: 503 });
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    state.acceptWebSocket(server, tags);
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    server.send(snapshot);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Clients only listen; anything they send is ignored (ping/pong is answered without waking us). */
  async webSocketMessage(_ws: WebSocket, _message: string | ArrayBuffer): Promise<void> {}

  async webSocketClose(ws: WebSocket, code: number, _reason: string, _wasClean: boolean): Promise<void> {
    try {
      ws.close(code >= 1000 && code < 5000 && code !== 1005 && code !== 1006 ? code : 1000);
    } catch {
      /* already closed */
    }
  }
}
