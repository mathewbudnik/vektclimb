// Usage: npm run demo:league -- --me "<display name>"
// Writes apps/worker/seed/local-demo-league.sql for LOCAL D1 only, and prints the one command that
// applies it. It never runs anything remote and refuses --remote.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildDemoLeagueSql } from './demo-league-sql';

const args = process.argv.slice(2);
if (args.includes('--remote') || args.includes('--apply')) {
  console.error('demo:league is local-only: it never writes to the remote database.');
  process.exit(1);
}
const me = args.includes('--me') ? args[args.indexOf('--me') + 1] : undefined;
if (!me) {
  console.error('usage: npm run demo:league -- --me "<your display name>"');
  process.exit(1);
}
const workerDir = fileURLToPath(new URL('../apps/worker/', import.meta.url));
mkdirSync(`${workerDir}seed`, { recursive: true });
writeFileSync(`${workerDir}seed/local-demo-league.sql`, buildDemoLeagueSql({ me, now: Date.now(), timeZone: 'America/Chicago' }));
console.log('wrote apps/worker/seed/local-demo-league.sql. Apply it locally with:');
console.log('  cd apps/worker && npx wrangler d1 execute vektclimb-db --local --file seed/local-demo-league.sql');
