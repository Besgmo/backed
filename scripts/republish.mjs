// Publishes the three realms again on the running local chain, under another test account, and points the app at
// them: a clean state for a new seed without waiting for the node to start again.
//
//   node scripts/republish.mjs [account]     (default: sponsor)
import { join } from 'node:path';
import { RUN, addpkg, saveState, state } from './lib/chain.mjs';
import { PACKAGES, paths, writePackage } from './lib/package.mjs';

const who = process.argv[2] || 'sponsor';
const now = state();
const owner = now.accounts[who];
if (!owner) throw new Error(`no test account "${who}"`);
if (now.chainId !== 'dev') throw new Error('local chain only');

const pkgs = paths(owner);
const deployed = {};
for (const name of PACKAGES) {
  const dir = join(RUN, 'node', 'pkg', name);
  writePackage(name, owner, dir);
  console.log(`publish ${pkgs[name]}`);
  const out = await addpkg(who, pkgs[name], dir);
  if (!out.ok) {
    console.error(out.out.slice(0, 2000));
    process.exit(1);
  }
  deployed[name] = { hash: out.hash, gasUsed: out.gasUsed };
}
saveState({ ...now, pkg: pkgs.backed, pkgs, deployed, startedAt: new Date().toISOString() });
console.log('published; seed it with node scripts/seed.mjs');
