// The whole money cycle on a local chain, with the refusals that protect it.
// Takes about five minutes: the two goal campaigns have to reach their deadline.
//
//   node scripts/localnet.mjs   (first)
//   node scripts/e2e.mjs
import { GNOT, balance, call, keys, must, query, read, state } from './lib/chain.mjs';

const { pkg, pkgs } = state();
const who = await keys();
const now = () => Math.floor(Date.now() / 1000);
let passed = 0;

function check(name, ok, detail = '') {
  if (!ok) throw new Error(`FAILED: ${name} ${detail}`);
  passed += 1;
  console.log(`ok  ${name}`);
}

/** A call the realm must refuse, for the stated reason. */
async function refused(name, account, realm, func, args, opts, why) {
  const r = await call(account, realm, func, args, opts);
  check(name, !r.ok && r.reason.includes(why), r.ok ? '(it was accepted)' : `(${r.reason})`);
}

const campaign = (id) => read(pkg, `CampaignJSON(${id})`);
const tide = async (account) =>
  Number((await query('vm/qeval', `${pkgs.tidetoken}.BalanceOf("${who[account]}")`)).match(/\((\d+) /)[1]);

const deadline = now() + 170;
const create = async (title, model, goal, tiers) => Number((await must('maker', pkg, 'CreateCampaign',
  [title, 'End to end check.', 'Made by scripts/e2e.mjs.', 'opensource', model, goal * GNOT, deadline, '', '', '', 'field-notes', tiers],
  { gas: 80_000_000 })).ret);

const reached = await create('E2E reaches its goal', 'goal', 60, `Supporter|${10 * GNOT}|0|a\nBacker|${20 * GNOT}|0|b\nPatron|${30 * GNOT}|1|c`);
const missed = await create('E2E misses its goal', 'goal', 500, `Supporter|${10 * GNOT}|0|a`);
const flexible = await create('E2E flexible', 'flexible', 100, `Supporter|${10 * GNOT}|0|a`);
const { realm } = await read(pkg, 'StatsJSON()');

const back = async (account, id, tier, price) => Number((await must(account, pkg, 'Back', [id, tier], { send: price * GNOT })).ret);
const patron = await back('ada', reached, 2, 30);
await back('bo', reached, 1, 20);
const small = await back('cy', reached, 0, 10);
const lost = await back('ada', missed, 0, 10);

const before = await balance(who.maker);
await back('bo', flexible, 0, 10);
check('a flexible pledge reaches the maker in the same block', (await balance(who.maker)) - before === 10 * GNOT);

await refused('a wrong amount is refused', 'cy', pkg, 'Back', [reached, 0], { send: 9 * GNOT }, '');
await refused('a sold out tier is refused', 'bo', pkg, 'Back', [reached, 2], { send: 30 * GNOT }, '');
await refused('no payout before the campaign closes', 'maker', pkg, 'Withdraw', [reached], {}, '');
await refused('no refund while the campaign is open', 'ada', pkg, 'Refund', [lost], {}, '');
await refused('a held pass does not open the wall yet', 'ada', pkgs.backstage, 'Sign', [reached, 'Too early'], {}, '');

const wait = deadline + 6 - now();
if (wait > 0) {
  console.log(`..  waiting ${wait} s for the deadline`);
  await new Promise((r) => setTimeout(r, wait * 1000));
}
await must('cy', pkg, 'Finalize', [reached]);
await must('cy', pkg, 'Finalize', [missed]);
check('the goal that was met reads funded', (await campaign(reached)).state === 'funded');
check('the goal that was missed reads failed', (await campaign(missed)).state === 'failed');
await refused('no pledge after the deadline', 'bo', pkg, 'Back', [reached, 0], { send: 10 * GNOT }, '');

await refused('a stranger cannot take the payout', 'cy', pkg, 'Withdraw', [reached], {}, '');
let held = await balance(realm);
await must('maker', pkg, 'Withdraw', [reached]);
check('the payout moves exactly what was pledged', held - (await balance(realm)) === 60 * GNOT);
await refused('the payout happens once', 'maker', pkg, 'Withdraw', [reached], {}, '');

const drawn = await query('vm/qeval', `${pkgs.tidetoken}.HasUsedFaucet("${who.maker}")`);
if (!drawn.includes('true')) await must('maker', pkgs.tidetoken, 'Faucet', []);
const per = [100_00, 200_00, 300_00];
const pool = per[0] + per[1] + per[2];
await refused('a drop cannot open before its pool is approved', 'maker', pkg, 'OpenDrop',
  [reached, 'Unfunded', `${pkgs.tidetoken}.TIDE`, per.join(','), 3600], {}, '');
await must('maker', pkgs.tidetoken, 'Approve', [realm, pool]);
const drop = Number((await must('maker', pkg, 'OpenDrop', [reached, 'E2E drop', `${pkgs.tidetoken}.TIDE`, per.join(','), 3600])).ret);

await refused('only the holder claims', 'cy', pkg, 'ClaimDrop', [drop, patron], {}, '');
const had = await tide('ada');
await must('ada', pkg, 'ClaimDrop', [drop, patron]);
check('the claim pays the tier amount', (await tide('ada')) - had === per[2]);
await refused('a pass claims once', 'ada', pkg, 'ClaimDrop', [drop, patron], {}, '');

await must('ada', pkgs.backstage, 'Sign', [reached, 'End to end was here']);
check('a Patron pass opens the second realm', (await query('vm/qrender', `${pkgs.backstage}:`)).includes('End to end was here'));
await refused('a lower tier does not', 'cy', pkgs.backstage, 'Sign', [reached, 'Let me in'], {}, '');

await must('cy', pkg, 'TransferPass', [who.sponsor, small]);
await refused('the old holder cannot claim a sent pass', 'cy', pkg, 'ClaimDrop', [drop, small], {}, '');
const fresh = await tide('sponsor');
await must('sponsor', pkg, 'ClaimDrop', [drop, small]);
check('the drop travels with the pass', (await tide('sponsor')) - fresh === per[0]);

await refused('only the backer takes the refund', 'bo', pkg, 'Refund', [lost], {}, '');
held = await balance(realm);
await must('ada', pkg, 'Refund', [lost]);
check('the refund returns exactly the pledge', held - (await balance(realm)) === 10 * GNOT);
await refused('a refund happens once', 'ada', pkg, 'Refund', [lost], {}, '');

console.log(`\n${passed} checks passed`);
