// Records what the app reads from the local chain into web/demo/snapshot.json, so that a
// read-only preview can be hosted without a node: `npm run build:demo` in web/.
//
//   node scripts/snapshot.mjs      (with localnet.mjs and seed.mjs done)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { query, read, state } from './lib/chain.mjs';

const { pkg, pkgs, chainId, accounts } = state();
const answers = {};

/** The value inside a qeval answer: `("text" string)`, `(5 int64)`, `(true bool)`. */
async function value(realm, expr) {
  const text = (await query('vm/qeval', `${realm}.${expr}`)).trim();
  const m = /^\((.*) [a-z0-9]+\)$/s.exec(text);
  if (!m) throw new Error(`unexpected answer to ${expr}: ${text.slice(0, 200)}`);
  return m[1].startsWith('"') ? JSON.parse(m[1]) : m[1];
}

// The keys are the expressions exactly as web/src/chain.ts writes them.
const json = async (expr) => (answers[expr] = await read(pkg, expr));
const own = async (realm, expr) => (answers[`${realm}.${expr}`] = await value(realm, expr));

const stats = await json('StatsJSON()');
await json('ListJSON(0, 24)');
await json('RecentJSON(16)');
for (let id = 1; id <= stats.campaigns; id++) await json(`CampaignJSON(${id})`);
for (let id = 1; id <= stats.passes; id++) answers[`PassSVG(${id})`] = await value(pkg, `PassSVG(${id})`);

const people = Object.entries(accounts).filter(([name]) => name !== 'deployer').map(([name, address]) => ({ name, address }));
for (const { address } of people) {
  const who = JSON.stringify(address);
  await json(`WalletJSON(${who})`);
  await own(pkgs.tidetoken, `BalanceOf(${who})`);
  await own(pkgs.tidetoken, `HasUsedFaucet(${who})`);
  for (let id = 1; id <= stats.campaigns; id++) await own(pkgs.backstage, `CanSign(${who}, ${id})`);
}
await own(pkgs.backstage, 'Render("")');

const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'web', 'demo', 'snapshot.json');
mkdirSync(dirname(file), { recursive: true });
const text = JSON.stringify({ chainId, pkg, takenAt: new Date().toISOString(), accounts: people, answers });
writeFileSync(file, text);
console.log(`${file}: ${Object.keys(answers).length} answers, ${Math.round(Buffer.byteLength(text) / 1024)} KB`);
