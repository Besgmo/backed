// Starts a fresh local chain, publishes the three realms and keeps running.
//
//   node scripts/localnet.mjs          (Ctrl+C stops it)
//   node scripts/localnet.mjs --keep   starts the node again on the chain it already has, campaigns and all
//
// Needs gnoland and gnokey v1.8.0 and a gno checkout (docs/setup.md).
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACCOUNTS, CHAIN_ID, GNOHOME, GNOLAND, GNOROOT, RPC, RPC_PORT, RUN, STATE_FILE, addpkg, ensureKeys, saveState, waitForNode } from './lib/chain.mjs';
import { PACKAGES, paths, writePackage } from './lib/package.mjs';

const node = join(RUN, 'node');
const config = join(node, 'data', 'config', 'config.toml');
const keep = process.argv.includes('--keep') && existsSync(config) && existsSync(STATE_FILE);
mkdirSync(RUN, { recursive: true });
if (!keep) {
  rmSync(node, { recursive: true, force: true }); // every other start is a new chain
  rmSync(STATE_FILE, { force: true });
}
mkdirSync(node, { recursive: true });

console.log('accounts');
const addr = await ensureKeys();

const balances = join(node, 'balances.txt');
if (!keep) {
  const base = readFileSync(join(GNOROOT, 'gno.land', 'genesis', 'genesis_balances.txt'), 'utf8');
  writeFileSync(balances, `${base.trimEnd()}\n${ACCOUNTS.map((n) => `${addr[n]}=100000000000ugnot # ${n}`).join('\n')}\n`);
}

// Our own ports, so that another local chain on this computer is left alone.
const set = (key, value) => execFileSync(GNOLAND, ['config', 'set', '-config-path', config, key, value], { stdio: 'ignore' });
if (!keep) execFileSync(GNOLAND, ['config', 'init', '-config-path', config], { stdio: 'ignore' });
set('rpc.laddr', `tcp://127.0.0.1:${RPC_PORT}`);
set('p2p.laddr', `tcp://127.0.0.1:${RPC_PORT - 1}`);
set('rpc.timeout_broadcast_tx_commit', '90s'); // a busy computer must not turn a slow block into a failed call
set('application.query_timeout', '60s'); // nor a slow read into an error on the page

console.log('node (the first start replays the example packages, about a minute)');
const log = openSync(join(node, 'node.log'), keep ? 'a' : 'w');
const child = spawn(GNOLAND, ['start', '--lazy', '--chainid', CHAIN_ID, '--data-dir', join(node, 'data'),
  '--genesis', join(node, 'genesis.json'), '--genesis-balances-file', balances,
  '--skip-genesis-sig-verification', '--gnoroot-dir', GNOROOT, '--log-level', 'error'],
{ cwd: node, stdio: ['ignore', log, log], env: { ...process.env, GNOROOT, GNOHOME } });
child.on('exit', (code) => { console.log(`node stopped (${code}); see ${join(node, 'node.log')}`); process.exit(code ?? 1); });
const stop = () => { child.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

await waitForNode();

async function publish() {
  const pkgs = paths(addr.deployer);
  const deployed = {};
  for (const name of PACKAGES) {
    const dir = join(node, 'pkg', name);
    writePackage(name, addr.deployer, dir);
    console.log(`publish ${pkgs[name]}`);
    const out = await addpkg('deployer', pkgs[name], dir);
    if (!out.ok) {
      console.error(out.out.slice(0, 4000));
      child.kill();
      process.exit(1);
    }
    deployed[name] = { hash: out.hash, gasUsed: out.gasUsed };
  }
  saveState({ pkg: pkgs.backed, pkgs, rpc: RPC, chainId: CHAIN_ID, accounts: addr, deployed, startedAt: new Date().toISOString() });
}

if (!keep) await publish();
console.log(`ready: ${RPC}`);
