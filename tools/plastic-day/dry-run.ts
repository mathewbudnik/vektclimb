// Usage: npx tsx tools/plastic-day/dry-run.ts --day <day.json> --lookup <plastic-lookup.json> --mode new-set|live [--include-bank] [--ungraded-as-unknown]
// DRY RUN ONLY: reads two local files and prints what copying the day into Plastic would do. No network, no token,
// nothing sent. day.json is GET /api/setter/gyms/:slug/day/:date (see sst-day-2026-12-15.json for the trimmed shape);
// the lookup is Plastic's walls, colours and grades (see sst-lookup-2026-12-15.json).
import { readFileSync } from 'node:fs';
import { distributionOf, planDay, vektNoteOf, type DayInput, type PlasticLookup } from './plan';

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const dayFile = flag('--day');
const lookupFile = flag('--lookup');
const mode = flag('--mode');
if (!dayFile || !lookupFile || (mode !== 'new-set' && mode !== 'live')) {
  console.error('usage: npx tsx tools/plastic-day/dry-run.ts --day <day.json> --lookup <plastic-lookup.json> --mode new-set|live [--include-bank] [--ungraded-as-unknown]');
  process.exit(1);
}
const day = JSON.parse(readFileSync(dayFile, 'utf8')) as DayInput;
const lookup = JSON.parse(readFileSync(lookupFile, 'utf8')) as PlasticLookup;
const plans = planDay(day, lookup, { includeBank: args.includes('--include-bank'), ungradedAsUnknown: args.includes('--ungraded-as-unknown') });

console.log(`DRY RUN: nothing is sent. Day ${day.date} at ${lookup.gym}, ${plans.length} wall(s) with a planned set.\n`);
let calls = 0;
for (const p of plans) {
  console.log(`${p.vektWallName} -> Plastic ${p.plasticWallName ?? '(none)'} (wall ${p.plasticWallId ?? '-'})`);
  if (p.refused) {
    console.log(`  NOT SENT: ${p.refused}\n`);
    continue;
  }
  if (p.climbs.length === 0) {
    console.log(`  nothing to add (${p.skipped.length} planned, none taken yet)\n`);
    continue;
  }
  if (mode === 'live') {
    console.log(`  Into the wall's live set ${p.liveWallSetId}, as Plastic's + does: shows in Plastic at once as Not set. Nothing else on the wall changes.`);
  } else {
    console.log(`  1. createWallSet: a new pending set "${p.setName}" (Set Immediately off). Wall set ${p.liveWallSetId} stays live until you press Publish Set.`);
    console.log(`     Publish Set then REPLACES everything live on ${p.plasticWallName}: right after a full strip of the zone, not for a fill-in.`);
    console.log(`     variables ${JSON.stringify({ name: p.setName, wall_id: p.plasticWallId, set_immediately: false, date: `${day.date}T12:00:00.000Z`, notes: vektNoteOf(day.date), distribution: distributionOf(p), use_circuit_custom: false })}`);
    calls++;
  }
  console.log('  then, per climb, left to right along the wall:');
  console.log('     #  colour     grade dot (x,y)       call');
  p.climbs.forEach((c, i) => {
    const dot = c.location ?? 'none: place by hand';
    const add = mode === 'live' ? `createClimb(wall_set_id ${p.liveWallSetId}, circuit ${c.circuitId}, grade ${c.gradeId}) + ` : '';
    const call = add + (c.location ? 'updateClimb (dot only; status stays Not set)' : 'no dot');
    if (mode === 'live') calls++;
    if (c.location) calls++;
    console.log(`     ${String(i + 1).padStart(2)} ${c.colour.padEnd(10)} ${c.grade.padEnd(4)} ${dot.padEnd(16)} ${call}`);
  });
  for (const s of p.skipped) console.log(`     not sent: ${s.setterClimbId.slice(0, 8)} ${s.reason}`);
  console.log('');
}
console.log(`Would send ${calls} write(s). Never sent: updateWall (Publish Set), any strip or delete, any status change.`);
console.log(`Send with: npx tsx tools/plastic-day/send.ts --day ${dayFile} --lookup ${lookupFile} --ledger tools/plastic-day/ledger-${lookup.gym}.json --mode ${mode}${args.includes('--ungraded-as-unknown') ? ' --ungraded-as-unknown' : ''} --wall <id> --yes-add-to-plastic-wall <id>`);
