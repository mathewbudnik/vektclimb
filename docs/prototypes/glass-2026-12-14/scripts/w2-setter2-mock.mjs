// w2-setter2 (wave 2, 2026-12-15): copied from setter-a-mock.mjs, with this worktree as ROOT and setter-b-mock.mjs's
// clashes and setters answers added, so one mock serves every setter screen.
// Invented setter data for Silver Street, shaped to the shared Zod schemas (packages/shared/src/setter*.ts), served by
// Playwright route interception so the setter screens open signed in with no worker. Copied from the setter-b agent's
// setter-b-mock.mjs (same swarm, 2026-12-14) and changed for setter-a: this worktree's fixtures, Zone 8's climbs placed
// along its face (so the map and the wall page show grade pills), and the climber map's own endpoints (the map-first
// setter map draws the climber payload, /api/gyms/sst, from apps/web/e2e/fixtures/sst-gym.json).
// installSetterApi(page) registers a catch-all first (Playwright tries the newest route first), so anything not mocked
// answers 404 and is listed in `missed`.
import fs from 'node:fs';

// The worktree this file is in (integrator, wave 2: was glass-w2-setter2 by name; the tour imports it from glass-w2-all).
const ROOT = new URL('../../../..', import.meta.url).pathname.replace(/\/$/, '');
const CLIMBER_GYM = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const FLOOR = JSON.parse(fs.readFileSync(`${ROOT}/apps/web/src/setter/sstFloor.fixture.json`, 'utf8'));
const DAY_MS = 864e5;
const pad = (n) => String(n).padStart(2, '0');
const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const NOW = Date.now();
export const TODAY = dayOf(NOW);
const ago = (days) => NOW - days * DAY_MS;

export const STAFF = [
  { id: 'st-me', email: 'me@vekt.test', name: 'Mathew', role: 'admin', joined: true },
  { id: 'st-jul', email: 'juliana@vekt.test', name: 'Juliana', role: 'setter', joined: true },
  { id: 'st-zed', email: 'zed@vekt.test', name: 'Zed', role: 'setter', joined: true },
  { id: 'st-pri', email: 'priya@vekt.test', name: 'Priya', role: 'admin', joined: true },
  { id: 'st-sam', email: 'sam@vekt.test', name: 'Sam', role: 'setter', joined: false },
];
const NAMES = Object.fromEntries(STAFF.map((s) => [s.id, s.name]));
export const COLORS = [
  { id: 'co-yel', name: 'Yellow', hex: '#F2D13A', hex2: null, gradeStart: 0, gradeEnd: 1, sort: 0, family: 'warm' },
  { id: 'co-grn', name: 'Green', hex: '#3DB46D', hex2: null, gradeStart: 1, gradeEnd: 2, sort: 1, family: 'cool' },
  { id: 'co-org', name: 'Orange', hex: '#FD9827', hex2: null, gradeStart: 2, gradeEnd: 3, sort: 2, family: 'warm' },
  { id: 'co-blu', name: 'Blue', hex: '#3B7CF0', hex2: null, gradeStart: 3, gradeEnd: 4, sort: 3, family: 'cool' },
  { id: 'co-red', name: 'Red', hex: '#E5484D', hex2: null, gradeStart: 4, gradeEnd: 5, sort: 4, family: 'warm' },
  { id: 'co-pur', name: 'Purple', hex: '#8E4EC6', hex2: null, gradeStart: 5, gradeEnd: 6, sort: 5, family: 'cool' },
  { id: 'co-pnk', name: 'Pink', hex: '#F25AA7', hex2: null, gradeStart: 6, gradeEnd: 7, sort: 6, family: 'warm' },
  { id: 'co-blk', name: 'Black', hex: '#1F1F22', hex2: null, gradeStart: 7, gradeEnd: 10, sort: 7, family: 'neutral' },
  { id: 'co-wht', name: 'White', hex: '#F4F4F5', hex2: null, gradeStart: null, gradeEnd: null, sort: 8, family: 'neutral' },
  { id: 'co-tie', name: 'Tie-dye', hex: '#2CB5A8', hex2: '#F25AA7', gradeStart: 2, gradeEnd: 5, sort: 9, family: 'cool' },
];
const colorFor = (g) => (COLORS.find((c) => c.gradeStart != null && g >= c.gradeStart && g <= c.gradeEnd) ?? COLORS[8]).id;
const TAGS = [
  ...[['movement-mantle', 'Mantle'], ['movement-compression', 'Compression'], ['movement-dyno', 'Dyno']].map(([key, name], i) => ({ key, name, type: 'movement', color: '#2f7fd1', icon: 'child', sort: i })),
  ...[['holds-jug', 'Jug'], ['holds-sidepull', 'Sidepull'], ['holds-crimp', 'Crimp'], ['holds-pinch', 'Pinch'], ['holds-sloper', 'Sloper'], ['holds-pocket', 'Pocket']].map(([key, name], i) => ({ key, name, type: 'grip', color: '#e07b24', icon: 'hand-paper', sort: 10 + i })),
  ...[['movement-drop-knee', 'Drop knee'], ['movement-heel-hook', 'Heel hook'], ['movement-toe-hook', 'Toe hook']].map(([key, name], i) => ({ key, name, type: 'footwork', color: '#3c9a5f', icon: 'shoe-prints', sort: 20 + i })),
  ...[['terrain-slab', 'Slab'], ['terrain-vert', 'Vertical'], ['terrain-dihedral', 'Dihedral'], ['terrain-arete', 'Arête'], ['terrain-overhang', 'Overhang'], ['terrain-roof', 'Roof']].map(([key, name], i) => ({ key, name, type: 'style', color: '#6e56cf', icon: 'arrow-up', sort: 30 + i })),
].map((t, i) => ({ id: `tag-${i}`, key: t.key, name: t.name, type: t.type, color: t.color, icon: t.icon, builtin: true, retired: false }))
  .concat([{ id: 'tag-c1', key: 'custom-comp', name: 'Comp style', type: 'custom', color: '#d14343', icon: 'bolt', builtin: false, retired: false }]);

// Walls: the floor's 25, ages spread so the list and calendar read like a real gym. Two planned for today.
const AGES = [12, 40, 33, 5, 19, 26, 47, 8, 15, 22, 36, 3, 29, 44, 11, 17, 24, 31, 6, 38, 14, 21, 9, 27, 52];
const PLANNED = new Set(['sst-w4505', 'sst-w4506']);
const GRADES = [0, 1, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5, 6, 7];
const climbOf = (wallId, setId, i, over = {}) => {
  const grade = GRADES[(i * 5 + wallId.length) % GRADES.length];
  const tagKeys = [TAGS[(i * 3) % TAGS.length].key, ...(i % 3 === 0 ? [TAGS[(i * 7 + 4) % TAGS.length].key] : [])];
  return {
    id: `cl-${wallId}-${setId.slice(-3)}-${i}`, setId, wallId, colorId: colorFor(grade), grade, status: 7, setterIds: [STAFF[i % 4].id], tags: tagKeys,
    risk: i % 3, intensity: (i + 1) % 4, complexity: (i + 2) % 4, notes: null, name: null, gem: i === 2, benchmark: false, points: null, pin: null,
    dateSet: null, live: true, stripped: false, version: 3, claimedBy: STAFF[i % 4].id, stretch: Math.floor(i / 4), pos: i % 4, ...over,
  };
};
export const WALLS = FLOOR.walls.map((w, i) => {
  const age = AGES[i % AGES.length];
  const setDate = ago(age);
  const n = 6 + ((i * 7) % 7);
  const cur = { id: `set-${w.id}-cur`, name: 'Winter set', setDate, notes: null, status: 'current', climbs: Array.from({ length: n }, (_, j) => climbOf(w.id, `set-${w.id}-cur`, j, { dateSet: setDate })) };
  const planned = PLANNED.has(w.id)
    ? { id: `set-${w.id}-new`, name: 'Reset', setDate: NOW, notes: 'Strip the slab end first.', status: 'pending', climbs: Array.from({ length: 8 }, (_, j) => climbOf(w.id, `set-${w.id}-new`, j, { status: j < 3 ? 7 : j < 5 ? 3 : 1, live: false, claimedBy: j < 6 ? STAFF[j % 3].id : null, stretch: Math.floor(j / 4), pos: j % 4, dateSet: null })) }
    : null;
  return { floor: w, id: w.id, name: w.name, age, setDate, cur, planned, order: i };
});
// Zone 8's climbs, each placed at its own spot along the wall's first face (plan units), as Plastic's pins are.
export const PINNED = 'sst-w4494';
{
  const w = WALLS.find((x) => x.id === PINNED);
  const [[x0, y0], [x1, y1]] = w.floor.polyline;
  const n = w.cur.climbs.length;
  w.cur.climbs.forEach((c, i) => {
    const t = (i + 0.5) / n;
    c.pin = [Math.round((x0 + (x1 - x0) * t) * 10) / 10, Math.round((y0 + (y1 - y0) * t) * 10) / 10];
  });
}
const wallById = new Map(WALLS.map((w) => [w.id, w]));
const allClimbs = new Map(WALLS.flatMap((w) => [...w.cur.climbs, ...(w.planned?.climbs ?? [])]).map((c) => [c.id, c]));
export const ENTRY_CLIMB = WALLS.find((w) => w.planned).planned.climbs[3].id;

const gym = () => ({
  slug: 'sst', name: 'Silver Street', role: 'admin', runByVekt: true, staleWeeks: 6,
  walls: WALLS.map((w) => ({ id: w.id, name: w.name, setDate: w.setDate, climbs: w.cur.climbs.length, pending: !!w.planned, stale: w.age > 42 })),
  colors: COLORS, staff: STAFF,
});
const due = () => ({
  today: TODAY, over: WALLS.filter((w) => w.age > 42).length, unread: 2,
  day: { date: TODAY, walls: WALLS.filter((w) => w.planned).map((w) => ({ id: w.id, name: w.name, slots: 8, done: 3, setters: ['Mathew', 'Juliana', 'Zed'] })) },
  walls: WALLS.map((w) => ({ id: w.id, name: w.name, setDate: w.setDate, ageDays: w.age, rotationWeeks: 6, ownRotation: null, stretchSize: 4, daysLeft: 42 - w.age, climbs: w.cur.climbs.length, pendingDate: w.planned ? NOW : null })),
});
const TARGETS = { 0: 3, 1: 5, 2: 7, 3: 8, 4: 8, 5: 7, 6: 5, 7: 3, 8: 2, 9: 1, 10: 1 };
const setterDay = (date) => ({
  date, rev: 'r1', me: 'st-me', unread: 2, targets: TARGETS, maxGrade: 10,
  walls: WALLS.map((w) => {
    const set = date === TODAY && w.planned ? { id: w.planned.id, status: 'pending', climbs: w.planned.climbs } : null;
    return {
      id: w.id, name: w.name, structure: /^Zone/.test(w.name) ? 'Zones' : w.name, wallOrder: w.order, stretchSize: 4, targets: null,
      stretches: set ? [{ n: 0, staffId: 'st-me' }, { n: 1, staffId: 'st-jul' }] : [], set, otherPending: null,
      live: w.cur.climbs.map((c) => ({ id: c.id, colorId: c.colorId, grade: c.grade })), ageDays: w.age, rotationWeeks: 6,
    };
  }),
  colors: COLORS, clashes: [['co-red', 'co-grn']], staff: STAFF, names: NAMES, warnings: [],
});
const setterWall = (id) => {
  const w = wallById.get(id) ?? WALLS[0];
  return {
    id: w.id, name: w.name, gymSlug: 'sst', polyline: w.floor.polyline, zone: w.floor.zone, labelAt: w.floor.labelAt, pads: [], parts: w.floor.parts,
    current: w.cur, pending: w.planned, past: [{ id: `set-${w.id}-old`, name: 'Autumn set', setDate: ago(w.age + 45) }], ageDays: w.age, rotationWeeks: 6, rev: 'r1',
  };
};
const floor = () => ({
  ...FLOOR,
  walls: FLOOR.walls.map((f) => { const w = wallById.get(f.id); return { ...f, setDate: w.setDate, pending: !!w.planned, climbs: w.cur.climbs.map((c) => ({ id: c.id, colorId: c.colorId, grade: c.grade, pin: c.pin })) }; }),
});
const assignment = (date) => ({ date, sets: WALLS.filter((w) => w.planned && date === TODAY).map((w) => ({ wall: { id: w.id, name: w.name }, set: w.planned })) });
const ready = (date) => ({
  date, walls: WALLS.filter((w) => w.planned && date === TODAY).map((w) => ({
    wallId: w.id, wallName: w.name, setId: w.planned.id, status: 'pending', ready: 3,
    problems: w.planned.climbs.slice(3, 6).map((c) => ({ climbId: c.id, problems: ['not_complete'], color: { ...COLORS.find((k) => k.id === c.colorId), retired: false }, grade: `V${c.grade}`, holder: c.claimedBy, holderName: NAMES[c.claimedBy] ?? null, canPublish: false })),
  })),
});
const plusDays = (n) => dayOf(NOW + n * DAY_MS);
const TASKS = [
  { id: 't1', kind: 'strip', title: 'Strip Zone 17 before the crew arrives', wallId: 'sst-w4505', wallName: 'Zone 17', dueDay: TODAY, assignee: 'st-me', doneAt: null, doneBy: null, createdBy: 'st-pri' },
  { id: 't2', kind: 'wash', title: 'Wash the volumes off Zone 18', wallId: 'sst-w4506', wallName: 'Zone 18', dueDay: TODAY, assignee: 'st-jul', doneAt: null, doneBy: null, createdBy: 'st-me' },
  { id: 't3', kind: 'inspect', title: 'Check the spinning jug on Arch', wallId: 'sst-w4497', wallName: 'Arch', dueDay: plusDays(2), assignee: null, doneAt: null, doneBy: null, createdBy: 'st-me' },
  { id: 't4', kind: 'other', title: 'Order more Tie-dye holds', wallId: null, wallName: null, dueDay: null, assignee: 'st-pri', doneAt: null, doneBy: null, createdBy: 'st-pri' },
  { id: 't5', kind: 'strip', title: 'Strip the pink on Portside', wallId: 'sst-w4503', wallName: 'Portside', dueDay: plusDays(-2), assignee: 'st-zed', doneAt: ago(1), doneBy: 'st-zed', createdBy: 'st-me' },
];
const calendar = (from, to) => {
  const days = [];
  for (let t = Date.parse(`${from}T12:00:00`); dayOf(t) <= to; t += DAY_MS) {
    const day = dayOf(t);
    const sets = day === TODAY ? WALLS.filter((w) => w.planned).map((w) => ({ wallId: w.id, wallName: w.name, status: 'pending', slots: 8, taken: 6 })) : [];
    const n = new Date(t).getDate();
    if (n % 7 === 2) sets.push({ wallId: WALLS[n % 25].id, wallName: WALLS[n % 25].name, status: day < TODAY ? 'current' : 'pending', slots: 10, taken: day < TODAY ? 10 : 4 });
    const off = n % 6 === 1 ? ['st-zed'] : n % 9 === 4 ? ['st-jul', 'st-sam'] : [];
    const tasks = TASKS.filter((x) => x.dueDay === day && !x.doneAt).length;
    const dueWalls = day === TODAY ? WALLS.filter((w) => w.age > 42).map((w) => ({ id: w.id, name: w.name, ageDays: w.age, rotationWeeks: 6 })) : [];
    if (sets.length || off.length || tasks || dueWalls.length) days.push({ day, sets, off, tasks, due: dueWalls.map((w) => w.name), dueWalls, conflicts: [] });
  }
  return { days, names: NAMES };
};
const gradesCount = (seed) => Object.fromEntries(Array.from({ length: 11 }, (_, g) => [String(g), Math.max(0, Math.round(9 - Math.abs(g - 4) * 1.7 + ((g * seed) % 3)))]));
const reportSetters = (from, to) => ({
  from, to, total: 212, runByVekt: true,
  setters: STAFF.slice(0, 4).map((s, i) => ({ staffId: s.id, name: s.name, climbs: 68 - i * 13, sets: 14 - i * 2, gems: 5 - i, grades: gradesCount(i + 1), styles: { 'holds-crimp': 9 - i, 'terrain-slab': 4 + i }, walls: 11 - i, perSet: Math.round(((68 - i * 13) / (14 - i * 2)) * 10) / 10, topColor: { name: COLORS[i + 2].name, hex: COLORS[i + 2].hex, count: 15 - i * 2 } })),
});
const reportSpread = () => ({
  total: WALLS.reduce((n, w) => n + w.cur.climbs.length, 0), grades: gradesCount(2), colors: COLORS.slice(0, 8).map((c, i) => ({ colorId: c.id, name: c.name, hex: c.hex, count: 9 + ((i * 5) % 11) })),
  styles: { 'holds-crimp': 22, 'terrain-slab': 14, 'movement-dyno': 6, 'holds-sloper': 18 }, targets: TARGETS,
  walls: WALLS.slice(0, 10).map((w, i) => ({ id: w.id, name: w.name, total: w.cur.climbs.length, grades: gradesCount(i) })),
});
const reportClimbs = () => ({
  climbs: WALLS.slice(0, 8).flatMap((w) => w.cur.climbs.slice(0, 4)).map((c, i) => ({
    id: `live-${c.id}`, wallName: wallById.get(c.wallId).name, colorId: c.colorId, colorName: COLORS.find((k) => k.id === c.colorId).name, hex: COLORS.find((k) => k.id === c.colorId).hex, hex2: null,
    grade: c.grade, consensus: i % 4 === 0 ? c.grade + 1 : i % 5 === 0 ? Math.max(0, c.grade - 1) : c.grade, stiffness: i % 4 === 0 ? 1 : i % 5 === 0 ? -1 : 0,
    sends: (i * 7) % 23, tries: (i * 11) % 31, ageDays: wallById.get(c.wallId).age, setters: [NAMES[c.setterIds[0]]], setterClimbId: c.id, setterIds: c.setterIds,
  })),
});
const engagement = () => {
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(NOW); d.setDate(1); d.setMonth(d.getMonth() - 11 + i); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; });
  return { from: months[0], to: months[11], months: months.map((m, i) => ({ month: m, activeClimbers: 140 + i * 9, visits: 900 + i * 60, sends: 2100 + i * 130, tries: 3900 + i * 170 })), activeClimbers: 612, sendsByGrade: gradesCount(3), liveClimbs: 236, untriedLive: 18 };
};
const feedback = (mine) => ({
  climbs: reportClimbs().climbs.slice(0, mine ? 6 : 14).map((c, i) => ({
    id: c.id, setterClimbId: c.setterClimbId, wallName: c.wallName, colorName: c.colorName, hex: c.hex, hex2: null, grade: c.grade, consensus: c.consensus,
    votes: { harder: (i * 3) % 7, asSet: 4 + (i % 5), easier: (i * 2) % 5 }, sends: c.sends, tries: c.tries, setterTags: ['holds-crimp'], climberStyles: { crimpy: 3 }, reactions: { fire: i % 4 }, setters: c.setters, mine: i % 2 === 0,
  })),
});
const adminWalls = () => ({
  runByVekt: true,
  walls: WALLS.map((w, i) => ({ id: w.id, name: w.name, label: null, shown: w.name, order: i, retiredAt: i === 24 ? ago(90) : null, everSet: true, climbsUp: w.cur.climbs.length, setDate: w.setDate, pending: !!w.planned, madeHere: i === 23, editable: i === 23, rotationWeeks: i === 0 ? 0 : null, stretchSize: 4 })),
});
const drawing = () => ({ frame: [1000, 520], walls: FLOOR.walls.map((w) => ({ id: w.id, shown: w.name, polyline: w.polyline, retired: false })), pads: FLOOR.pads, floorLines: FLOOR.floorLines });
const ropes = () => ({ staleWeeksRope: null, limitWeeksRope: null, walls: WALLS.map((w) => ({ id: w.id, kind: 'boulder', anchorStart: null, anchorEnd: null, places: null, stretchSize: 4 })), blends: [], climbs: {} });
const notices = () => ({
  unread: 2,
  notices: [
    { id: 'n1', kind: 'assigned', text: 'Priya gave you stretch 1 on Zone 17', link: `/setter/sst/day/${TODAY}#wall-sst-w4505`, createdAt: NOW - 25 * 60e3, read: false },
    { id: 'n2', kind: 'task', text: 'New task: Strip Zone 17 before the crew arrives', link: '/setter/sst/tasks', createdAt: NOW - 3 * 3600e3, read: false },
    { id: 'n3', kind: 'warning', text: 'Juliana put a V4 next to your V4 on Zone 18', link: `/setter/sst/day/${TODAY}#wall-sst-w4506`, createdAt: ago(2), read: true },
  ],
});

/** Every GET the setter screens make, by path. */
export function answer(path, q) {
  let m;
  if (path === '/me') return { email: 'me@vekt.test', gyms: [{ slug: 'sst', name: 'Silver Street', role: 'admin' }, { slug: 'memorial', name: 'Memorial', role: 'setter' }] };
  if (path === '/gyms/sst') return gym();
  if (path === '/gyms/sst/due') return due();
  if (path === '/gyms/sst/floor') return floor();
  if (path === '/gyms/sst/tags') return TAGS;
  if (path === '/gyms/sst/ropes') return ropes();
  if (path === '/gyms/sst/set-dates') return [TODAY, plusDays(7), plusDays(14)];
  if (path === '/gyms/sst/targets') return { gym: TARGETS, staleWeeks: 6, walls: WALLS.slice(0, 12).map((w, i) => ({ id: w.id, name: w.name, targets: i === 3 ? { 2: 2, 3: 3, 4: 3, 5: 2 } : null, rotationWeeks: i === 0 ? 0 : i === 5 ? 8 : null, stretchSize: 4 })) };
  if (path === '/gyms/sst/tasks') return { tasks: q.get('open') ? TASKS.filter((t) => !t.doneAt) : TASKS, names: NAMES };
  if (path === '/gyms/sst/calendar') return calendar(q.get('from'), q.get('to'));
  if (path === '/gyms/sst/assignment') return assignment(q.get('date'));
  if (path === '/gyms/sst/reports/setters') return reportSetters(q.get('from'), q.get('to'));
  if (path === '/gyms/sst/reports/spread') return reportSpread();
  if (path === '/gyms/sst/reports/climbs') return reportClimbs();
  if (path === '/gyms/sst/reports/engagement') return engagement();
  if (path === '/gyms/sst/feedback') return feedback(q.get('mine') === '1');
  if (path === '/gyms/sst/admin/walls') return adminWalls();
  if (path === '/gyms/sst/admin/drawing') return drawing();
  if (path === '/gyms/sst/admin/settings') return { name: 'Silver Street', timezone: 'America/Chicago', address: '2201 Silver St, Houston, TX', staleWeeks: 6 };
  if (path === '/gyms/sst/climber-view') return { view: { hideGradesDays: 3, hideGradesDaysRope: 0, hideSetters: false }, tags: { fields: { setters: true, dateSet: true, style: false, gem: true }, layout: 'wide', paper: 'letter' } };
  if (path === '/gyms/sst/gym-menu') return { items: [{ id: 'm1', kind: 'hours', title: 'Hours & Info', body: { type: 'text', text: 'Mon to Fri 6 am to 11 pm. Weekends 8 am to 8 pm.' } }, { id: 'm2', kind: 'waiver', title: 'Waiver', body: { type: 'link', url: 'https://example.com/waiver' } }, { id: 'm3', kind: 'classes', title: 'Classes', body: { type: 'submenu', items: [{ title: 'Intro to bouldering', body: { type: 'link', url: 'https://example.com/intro' } }, { title: 'Technique', body: { type: 'text', text: 'Tuesdays at 7 pm.' } }] } }] };
  if (path === '/gyms/sst/contacts') return { contacts: [{ id: 'k1', firstName: 'Dana', lastName: 'Ruiz', email: 'dana@example.com', role: 'Gym manager' }, { id: 'k2', firstName: 'Lee', lastName: 'Park', email: 'lee@example.com', role: 'Owner' }] };
  if (path === '/gyms/sst/auto-reports') return { configs: [{ id: 'ar1', name: 'Monthly setting report', period: 'month', contactIds: ['k1'], runs: [{ id: 'run1', from: plusDays(-44), to: plusDays(-14), createdAt: ago(13), sent: true, sendNote: null }] }] };
  if (path === '/gyms/sst/notices') return notices();
  if (path === '/gyms/sst/clashes') return [{ a: 'co-red', b: 'co-grn', reason: 'red-green' }, { a: 'co-blk', b: 'co-pur', reason: 'dark' }];
  if (path === '/gyms/sst/setters') return { setters: STAFF.slice(0, 4).map((s, i) => ({ staffId: s.id, name: s.name, onTeam: true, cells: [0, 1, 2, 3, 4, 5, 6].map((g) => ({ kind: 'boulder', grade: g, colorId: colorFor(g), count: 1 + ((g * 3 + i * 5) % 6), gems: g === 2 + i ? 1 : 0 })) })).concat([{ staffId: 'st-old', name: 'Riley', onTeam: false, cells: [{ kind: 'boulder', grade: 3, colorId: 'co-blu', count: 4, gems: 0 }] }]) };
  if (path === '/push/settings') return { off: ['warning'], devices: 0, webKey: null };
  if (path === '/media/status') return { enabled: false };
  if ((m = path.match(/^\/gyms\/sst\/day\/([\d-]+)\/ready$/))) return ready(m[1]);
  if ((m = path.match(/^\/gyms\/sst\/day\/([\d-]+)$/))) return setterDay(m[1]);
  if ((m = path.match(/^\/walls\/([^/]+)\/live-set$/))) { const w = wallById.get(m[1]); return { current: { id: w.cur.id, name: w.cur.name, setDate: w.setDate, climbs: w.cur.climbs.length }, past: [{ id: `set-${w.id}-old`, name: 'Autumn set', setDate: ago(w.age + 45), climbs: 9 }] }; }
  if ((m = path.match(/^\/walls\/([^/]+)$/))) return setterWall(m[1]);
  if ((m = path.match(/^\/climbs\/([^/]+)\/walls$/))) return { walls: WALLS.slice(0, 3).map((w) => ({ id: w.id, name: w.name })), logged: false };
  if ((m = path.match(/^\/climbs\/([^/]+)$/))) return allClimbs.get(m[1]) ?? null;
  return undefined;
}

export async function installSetterApi(page, missed = []) {
  await page.route('**/api/**', (r) => {
    missed.push(new URL(r.request().url()).pathname);
    return r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_mocked"}' });
  });
  await page.route('**/api/setter/**', (r) => {
    const url = new URL(r.request().url());
    const path = url.pathname.replace(/^\/api\/setter/, '');
    if (r.request().method() !== 'GET') return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    const body = answer(path, url.searchParams);
    if (body === undefined || body === null) {
      missed.push(url.pathname);
      return r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_mocked"}' });
    }
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  // The climber map's payload, for the map-first setter map (and the climber map itself, for comparison).
  const json = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
  await page.route('**/api/gyms/sst', (r) => json(r, CLIMBER_GYM));
  await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
  await page.route('**/api/gyms/*/popularity', (r) => json(r, { since: new Date().toISOString(), climbs: {} }));
  await page.route('**/api/gyms/*/friends-tonight', (r) => json(r, { climbs: {}, sends: 0, climbers: 0 }));
  await page.route('**/api/me/projects', (r) => json(r, { open: [], sent: [], tries: 0 }));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [], flashedIds: [] }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
  await page.routeWebSocket('**/api/**', (ws) => ws.close());
}
