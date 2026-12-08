// Fills a fresh local chain with sample campaigns in every state: a funded one
// with an open reward drop, live ones, a charity and a failed one with refunds
// waiting. Takes a few minutes, because two campaigns have to reach their
// deadline for real.
//
//   node scripts/localnet.mjs   (first)
//   node scripts/seed.mjs
import { GNOT, call, must, read, state } from './lib/chain.mjs';
import { CAMPAIGNS } from './demo-data.mjs';

const { pkg, pkgs } = state();
const now = () => Math.floor(Date.now() / 1000);
const SHORT = Number(process.env.SEED_SHORT || 260);
const DAYS = { 'night-shelf': 24, lanternfall: 18, kiln: 9, 'field-notes': 31 };

const ids = {};
const shortEnd = now() + SHORT;
for (const c of CAMPAIGNS) {
  const deadline = DAYS[c.key] ? now() + DAYS[c.key] * 86400 : shortEnd;
  const r = await must(c.by, pkg, 'CreateCampaign', [c.title, c.summary, c.story, c.category, c.model, c.goal * GNOT,
    deadline, '', c.website, c.roadmap, c.key, c.tiers], { gas: 80_000_000 });
  ids[c.key] = Number(r.ret);
  console.log(`campaign ${ids[c.key]} ${c.title}`);
}

const price = async (key, tier) => (await read(pkg, `CampaignJSON(${ids[key]})`)).tiers[tier].price;
const prices = {};
async function back(who, key, tier) {
  prices[key + tier] ??= await price(key, tier);
  const r = await must(who, pkg, 'Back', [ids[key], tier], { send: prices[key + tier] });
  console.log(`  ${who} backed ${key} tier ${tier} -> pass ${r.ret}`);
  return Number(r.ret);
}

// The two short campaigns first, so that their deadlines can pass.
const adaSupporter = await back('ada', 'tidewatch', 0);
const adaPatron = await back('ada', 'tidewatch', 2);
await back('bo', 'tidewatch', 3);
await back('cy', 'tidewatch', 1);
await back('cy', 'tidewatch', 0);
const adaPaper = await back('ada', 'paper-orchestra', 1);
await back('bo', 'paper-orchestra', 0);
console.log(`short campaigns close in ${shortEnd - now()} s`);

// Sponsor matching, then the long campaigns.
await must('sponsor', pkg, 'FundMatch', [ids.lanternfall, 'Northlight Fund'], { send: 600 * GNOT });
await back('bo', 'lanternfall', 3);
await back('ada', 'lanternfall', 1);
await back('cy', 'lanternfall', 2);
await back('cy', 'lanternfall', 0);
await must('sponsor', pkg, 'FundMatch', [ids['night-shelf'], 'Harbour Trust'], { send: 400 * GNOT });
await back('ada', 'night-shelf', 1);
await back('cy', 'night-shelf', 2);
await must('bo', pkg, 'Donate', [ids['night-shelf'], 'For the winter evenings'], { send: 120 * GNOT });
await must('sponsor', pkg, 'Donate', [ids['night-shelf'], ''], { send: 300 * GNOT });
await back('bo', 'kiln', 2);
await back('cy', 'kiln', 1);
await back('ada', 'kiln', 0);
await back('bo', 'field-notes', 1);
await back('cy', 'field-notes', 2);

await must('maker', pkg, 'PostUpdate', [ids.tidewatch, 'First station in the water',
  'The prototype has been on the footbridge for nine days. It reported every ten minutes and survived one night below zero.']);
await must('studio', pkg, 'PostUpdate', [ids.lanternfall, 'The canyon is playable',
  'The first biome can be climbed from the floor to the rim. Closed beta passes get it first.']);
await must('shelter', pkg, 'PostUpdate', [ids['night-shelf'], 'Shelves are up',
  'The first two hundred books are on the shelves. The report with receipts follows at the end of the month.']);

const wait = shortEnd + 8 - now();
if (wait > 0) {
  console.log(`waiting ${wait} s for the short deadlines`);
  await new Promise((r) => setTimeout(r, wait * 1000));
}
await must('maker', pkg, 'Finalize', [ids.tidewatch]);
await must('press', pkg, 'Finalize', [ids['paper-orchestra']]);
await must('maker', pkg, 'Withdraw', [ids.tidewatch]);

// The reward drop: fund the pool, then open.
const { realm } = await read(pkg, 'StatsJSON()');
const per = [100_00, 300_00, 1200_00, 4000_00];
const tide = await read(pkg, `CampaignJSON(${ids.tidewatch})`);
const pool = tide.tiers.reduce((sum, t, i) => sum + t.minted * per[i], 0);
await must('maker', pkgs.tidetoken, 'Faucet', []);
await must('maker', pkgs.tidetoken, 'Approve', [realm, pool]);
const drop = await must('maker', pkg, 'OpenDrop', [ids.tidewatch, 'Network launch', `${pkgs.tidetoken}.TIDE`, per.join(','), 30 * 86400]);
console.log(`drop ${drop.ret} funded with ${pool / 100} TIDE`);

// The members' wall of the independent backstage realm. Ada's line is left for the demo to write.
await must('bo', pkgs.backstage, 'Sign', [ids.tidewatch, 'Station three goes by the old mill. I will check on it.']);

await must('ada', pkg, 'ClaimDrop', [drop.ret, adaSupporter]);
const refused = await call('ada', pkg, 'ClaimDrop', [drop.ret, adaSupporter]);
console.log(`second claim refused: ${refused.reason}`);
console.log(`ada can still claim pass ${adaPatron} and refund pass ${adaPaper}`);
console.log('seeded');
