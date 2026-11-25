"""VEKT balance simulation (planning tool, not product code).

Runs simulated pilot months over Momentum Silver Street's real climbs
(data/snapshots/sst-2026-11-22.json) to test the proposed game rules.
Usage: python3 balance_sim.py [runs]
"""
import json, random, statistics as st, sys, collections
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
SNAP = json.load(open(ROOT / 'data/snapshots/sst-2026-11-22.json'))
# Areas: engine's regionsFromGeometry(walls, 40px) on this snapshot.
AREAS = [["Arch", "Zone 1", "Zone 2", "Zone 3"], ["Portside", "Starboard"],
         ["Zone 6", "Zone 7", "Zone 8", "Zone 9", "Zone 10", "Zone 11", "Zone 12"],
         ["Zone 13", "Zone 14", "Zone 15", "Zone 16", "Zone 17", "Zone 18"],
         ["Zone 19", "Zone 20", "Zone 21", "Zone 22"], ["Zone 4", "Zone 5"]]
AREA_OF = {w: i for i, ws in enumerate(AREAS) for w in ws}
BANDS = [(0, 2), (3, 4), (5, 7), (8, 99)]          # Base Core Prime Apex
DIV = ['Base', 'Core', 'Prime', 'Apex']

def grade(c):
    for s in (c['grade'], c.get('consensus', '')):
        s = s.strip().lower()
        if s.startswith('v') and s[1:].split(' ')[0].isdigit():
            return int(s[1:].split(' ')[0])
    return None

CLIMBS = [(c['sourceId'], c['wallName'], grade(c)) for c in SNAP['climbs']
          if not c['stripped'] and grade(c) is not None]
ASC = collections.Counter()
for c in SNAP['climbs']:
    g = grade(c)
    if g is not None: ASC[g] += c.get('ascentCount', 0)

def div_of(level): return next(i for i, (lo, hi) in enumerate(BANDS) if lo <= level <= hi)

# A wall is its own unit in a division if it has >= 3 climbs in that band, else it pools into its area (engine thinLayerMin).
UNIT = {}
for w in AREA_OF:
    for d, (lo, hi) in enumerate(BANDS):
        n = sum(1 for _, cw, g in CLIMBS if cw == w and lo <= g <= hi)
        UNIT[(w, d)] = w if n >= 3 else f'area{AREA_OF[w]}'

REL = {2: 180, 1: 140, 0: 100, -1: 50, -2: 10}
def rel_points(delta, flash):
    if delta >= 2: p = 180
    elif delta <= -3: return 0
    else: p = REL[delta]
    if flash: p *= 1.5 if delta >= 0 else (1.2 if delta == -1 else 1)
    return p

DR = [1, 1, .7, .5, .35, .25, .18, .13, .1]
def dr(n): return DR[n] if n < len(DR) else .1

class P:
    def __init__(s, pid, level, freq, per_session, crew, declared=None):
        s.id, s.true, s.freq, s.per, s.crew = pid, level, freq, per_session, crew
        s.level = declared if declared is not None else level
        s.ticked, s.ticks = set(), []          # ticks: (day, grade)

def sample_level(rng):
    gs = [g for g in ASC if g <= 11]
    return min(11, rng.choices(gs, [ASC[g] for g in gs])[0] + 1)   # people climb below their max

def make_players(rng, scenario):
    ps, i = [], 0
    def add(level, freq, per, crew, declared=None):
        nonlocal i; ps.append(P(i, level, freq, per, crew, declared)); i += 1
    # Big crew: 6 regulars of mixed level
    for _ in range(6): add(sample_level(rng), 2, rng.randint(8, 14), 'Big6')
    # Duo: two keen, high-output climbers
    for _ in range(2): add(sample_level(rng), 3, rng.randint(18, 25), 'Duo')
    for k in range(3):                         # three trios of regulars
        for _ in range(3): add(sample_level(rng), 2, rng.randint(8, 14), f'Trio{k}')
    for _ in range(scenario.get('solos', 23)):  # solos: crew of one
        add(sample_level(rng), rng.choice([1, 1, 2, 2, 3]), rng.randint(5, 14), f'solo{i}')
    if scenario.get('machine'):
        add(5, 3, 45, f'solo{i}')                # one 45-send-a-session machine in Prime
    if scenario.get('sandbag'):
        add(7, 2, 12, f'solo{i}', declared=4)  # V7 climber who says "V4"
        ps[-1].cap = 4 if scenario['sandbag'] == 'strategic' else None  # strategic: only ever logs <= V4
    return ps

def session(rng, p, day, wallday):
    out = []
    hi = min(p.true + 2, getattr(p, 'cap', None) or 99)
    pool = [c for c in CLIMBS if c[0] not in p.ticked and p.true - 3 <= c[2] <= hi]
    rng.shuffle(pool)
    if getattr(p, 'laps', False):   # out of new climbs: lap ones you've done
        rep = [c for c in CLIMBS if c[0] in p.ticked and p.true - 2 <= c[2] <= hi]
        rng.shuffle(rep); pool += rep
    for cid, w, g in pool[:p.per * 2]:
        if len(out) >= p.per: break
        d_true = g - p.true
        if cid in p.ticked:
            out.append((cid, w, g, False)); continue
        if rng.random() > {-3: .98, -2: .95, -1: .85, 0: .55, 1: .2, 2: .05}[d_true]: continue
        flash = rng.random() < {-3: .8, -2: .65, -1: .45, 0: .2, 1: .05, 2: .01}[d_true]
        out.append((cid, w, g, flash))
    return out

def run(seed, sc):
    rng = random.Random(seed)
    ps = make_players(rng, sc)
    for p in ps: p.laps = sc.get('lap', 0) > 0
    score = collections.defaultdict(lambda: collections.defaultdict(float))  # (unit,div) -> pid -> pts
    last = collections.defaultdict(dict)                                      # (unit,div) -> pid -> day
    holders, changes, crew_hist = {}, 0, []
    late_changes, false_bumps = 0, []
    crew_laps = collections.defaultdict(lambda: collections.defaultdict(float))
    lap_refresh = collections.defaultdict(dict)
    sb_units_before_fix = 0
    sandbag_fix = None
    alpha = sc.get('alpha', 0.0)
    for day in range(30):
        for p in ps:
            if rng.random() > p.freq / 7: continue
            wallday = collections.Counter()
            d = div_of(p.level)
            for cid, w, g, flash in session(rng, p, day, wallday):
                lap = cid in p.ticked
                p.ticked.add(cid); p.ticks.append((day, g)); p.flashes = getattr(p, 'flashes', [])
                if g >= p.level: p.flashes.append(flash)   # at-or-above-level ticks feed the flash-rate check
                n = wallday[w]; wallday[w] += 1
                pts = rel_points(g - p.level, flash) * (dr(n) if sc.get('dr', True) else 1)
                if lap: pts *= sc.get('lap', 0)
                key = (UNIT[(w, d)], d)
                if lap and sc.get('lap_area_only'):
                    crew_laps[key][p.id] += pts   # laps feed the crew's area output, never the wall race
                else:
                    score[key][p.id] += pts
                if not lap or not sc.get('weekly_refresh'):
                    last[key][p.id] = day
                elif day - lap_refresh[key].get(p.id, -99) >= 7:   # a lap refreshes fade at most once a week
                    last[key][p.id] = day; lap_refresh[key][p.id] = day
            # placement: level = 4th-highest grade ticked (60-day window covers the month)
            top = sorted((g for _, g in p.ticks), reverse=True)
            if len(top) >= 4 and top[3] > p.level:
                p.level = top[3]
                if p.true != p.level or sandbag_fix is not None: pass
                if sc.get('sandbag') and p is ps[-1] and sandbag_fix is None and div_of(p.level) == div_of(p.true):
                    sandbag_fix = day
        # holders with fade: 96h shield then -10%/day of score
        mine = collections.Counter(h for h in holders.values() if h is not None)
        beta = sc.get('beta', 0)   # individual overextension: the more walls you hold, the weaker each hold
        def live(key, pid):
            idle = day - last[key][pid] - 4
            ext = 1 / (1 + beta * max(0, mine[pid] - 1))
            return score[key][pid] * ext * (max(0, 1 - .1 * idle) if idle > 0 else 1)
        for key in score:
            best = max(score[key], key=lambda pid: (live(key, pid), -last[key][pid]))
            if live(key, best) <= 0: best = None
            if holders.get(key, 'x') not in ('x', best):
                changes += 1
                if day >= 9: late_changes += 1
            holders[key] = best
        # flash-rate check: >= 8 at-level ticks with >= 60% flashed -> bump one grade
        for p in ps:
            f = getattr(p, 'flashes', [])
            if len(f) >= 8 and sum(f[-8:]) / 8 >= .6:
                p.level += 1; p.flashes = []
                if p.level > p.true: false_bumps.append(p.id)
                if sc.get('sandbag') and p is ps[-1] and sandbag_fix is None and div_of(p.level) == div_of(p.true):
                    sandbag_fix = day
        # crew areas per division: crew output = sum of members' live scores in area, divided by overextension
        held = collections.Counter(h for h in crew_hist[-1].values() if h) if crew_hist else collections.Counter()
        if sc.get('sandbag') and sandbag_fix is None:
            sb_units_before_fix = max(sb_units_before_fix, sum(1 for h in holders.values() if h == ps[-1].id))
        area_hold = {}
        cross = sc.get('cross')   # areas fought across all divisions (one colour per area) instead of per division
        for a in range(len(AREAS)):
            for d in ([None] if cross else range(4)):
                tot = collections.defaultdict(float)
                for key in score:
                    unit, kd = key
                    if (d is not None and kd != d) or not (unit == f'area{a}' or AREA_OF.get(unit) == a): continue
                    for pid in score[key]: tot[ps[pid].crew] += live(key, pid)
                    for pid in crew_laps.get(key, {}): tot[ps[pid].crew] += crew_laps[key][pid] * (live(key, pid) / score[key][pid] if score[key].get(pid) else 1)
                tot = {c: v / (1 + alpha * max(0, held[c] - 1)) for c, v in tot.items() if v > 0}
                area_hold[(a, d)] = max(tot, key=tot.get) if tot else None
        crew_hist.append(area_hold)
    final = crew_hist[-1]
    slots = [k for k, v in final.items() if v]
    cs = collections.Counter(final.values()); cs.pop(None, None)
    held_by = collections.Counter(h for h in holders.values() if h is not None)
    total = len(final)
    return dict(
        players=ps, holders=holders, held_by=held_by, changes=changes, late=late_changes,
        false_bumps=len(set(false_bumps)), sb_units=sb_units_before_fix,
        crew_share={c: n / total for c, n in cs.items()}, live_slots=len(slots),
        title=next((c for c, n in cs.items() if n / total >= sc.get('thr', .6)), None),
        five=next((c for c, n in cs.items() if n >= 5), None) if total == 6 else None,
        title_of_live=next((c for c, n in cs.items() if slots and n / len(slots) >= .6), None),
        units=len(score), sandbag_fix=sandbag_fix,
        ties=sum(1 for k in score if len(score[k]) > 1 and sorted(score[k].values())[-1] == sorted(score[k].values())[-2]))

def summary(name, sc, runs):
    R = [run(s, sc) for s in range(runs)]
    def m(f): return round(st.mean(f(r) for r in R), 2)
    print(f'\n## {name}  {sc}')
    print('units contested/month', m(lambda r: r['units']), '| holder changes/month', m(lambda r: r['changes']),
          '| changes days 10-30', m(lambda r: r['late']), '| layers tied at top', m(lambda r: r['ties']),
          '| honest players bumped past true level', m(lambda r: r['false_bumps']))
    print('share of players holding >=1 unit', m(lambda r: len(r['held_by']) / len(r['players'])))
    for f in (1, 2, 3):
        print(f'  {f}x/week players holding >=1:', m(lambda r: sum(1 for p in r['players'] if p.freq == f and p.id in r['held_by']) / max(1, sum(1 for p in r['players'] if p.freq == f))))
    for c in ('Big6', 'Duo', 'Trio0'):
        print(f'  {c} mean share of area slots:', m(lambda r: r['crew_share'].get(c, 0)))
    print('gym title (>=60% of slots) rate', m(lambda r: r['title'] is not None),
          '| title (>=60% of held slots) rate', m(lambda r: r['title_of_live'] is not None),
          '| held slots', m(lambda r: r['live_slots']))
    if sc.get('cross'):
        tw = collections.Counter(r['title'] for r in R if r['title']); print('  winners at 4 of 6:', dict(tw))
        t5 = collections.Counter(r['five'] for r in R if r['five']); print('  winners at 5 of 6:', dict(t5))
    tc = collections.Counter(r['title_of_live'] for r in R if r['title_of_live']); print('  title winners (held-slot rule):', dict(tc))
    if sc.get('machine'):
        print('  machine units held:', m(lambda r: r['held_by'].get(r['players'][-1].id, 0)),
              '| median other player:', m(lambda r: st.median([r['held_by'].get(p.id, 0) for p in r['players'][:-1]])))
    if sc.get('sandbag'):
        fx = [r['sandbag_fix'] for r in R]
        ok = [x for x in fx if x is not None]
        print('  sandbagger corrected by day:', round(st.mean(ok), 1) if ok else '-', '| never corrected:', sum(x is None for x in fx),
              '| most units held before correction:', m(lambda r: r['sb_units']))

if __name__ == '__main__':
    runs = int(sys.argv[1]) if len(sys.argv) > 1 else 100
    print('climbs', len(CLIMBS), '| units per division:', [len({UNIT[(w, d)] for w in AREA_OF}) for d in range(4)])
    summary('baseline', {}, runs)
    summary('overextension a=0.25', {'alpha': .25}, runs)
    summary('overextension a=0.5', {'alpha': .5}, runs)
    summary('machine, with diminishing returns', {'machine': 1}, runs)
    summary('machine, no diminishing returns', {'machine': 1, 'dr': False}, runs)
    summary('sandbagger (climbs at true level)', {'sandbag': 1}, runs)
    summary('sandbagger (strategic: only logs <= V4)', {'sandbag': 'strategic'}, runs)
    summary('areas across divisions', {'cross': 1}, runs)
    summary('areas across divisions, overextension a=0.25', {'cross': 1, 'alpha': .25}, runs)
    summary('areas across divisions, overextension a=0.5', {'cross': 1, 'alpha': .5}, runs)
    summary('areas across divisions, overextension a=1', {'cross': 1, 'alpha': 1}, runs)
    summary('laps at 30%, areas across divisions, a=0.5', {'cross': 1, 'alpha': .5, 'lap': .3}, runs)
    summary('laps at 30%, areas across divisions, a=1', {'cross': 1, 'alpha': 1, 'lap': .3}, runs)
    summary('laps at 30% for areas only, across divisions, a=0.5', {'cross': 1, 'alpha': .5, 'lap': .3, 'lap_area_only': 1}, runs)
    summary('laps at 30% for areas only, across divisions, a=1', {'cross': 1, 'alpha': 1, 'lap': .3, 'lap_area_only': 1}, runs)
    summary('laps at 30% for areas only, machine', {'machine': 1, 'lap': .3, 'lap_area_only': 1}, runs)
    summary('recommended: laps 30% areas only, cross, a=1, beta=0.1, machine', {'cross': 1, 'alpha': 1, 'lap': .3, 'lap_area_only': 1, 'beta': .1, 'machine': 1}, runs)
    summary('recommended: laps 30% areas only, cross, a=1, beta=0.1', {'cross': 1, 'alpha': 1, 'lap': .3, 'lap_area_only': 1, 'beta': .1}, runs)
    summary('recommended: laps 30% areas only, cross, a=1, beta=0.2, machine', {'cross': 1, 'alpha': 1, 'lap': .3, 'lap_area_only': 1, 'beta': .2, 'machine': 1}, runs)
    summary('chosen: laps 30% areas only, weekly lap refresh, cross, a=1, machine', {'cross': 1, 'alpha': 1, 'lap': .3, 'lap_area_only': 1, 'weekly_refresh': 1, 'machine': 1}, runs)
    summary('chosen: laps 30% areas only, weekly lap refresh, cross, a=1', {'cross': 1, 'alpha': 1, 'lap': .3, 'lap_area_only': 1, 'weekly_refresh': 1}, runs)
    summary('laps at 30%, machine', {'machine': 1, 'lap': .3}, runs)
    summary('laps at 30%, machine, no diminishing returns', {'machine': 1, 'lap': .3, 'dr': False}, runs)
