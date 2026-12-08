// What publishing to the Onyx testnet will take. Read-only and offline: this script
// holds no key and signs nothing. The commands it prints are run by the person who
// owns the test account.
//
//   node scripts/onyx.mjs status [g1address]   the chain, its libraries, what is already published
//   node scripts/onyx.mjs plan <g1address>     the packages to publish and the exact commands
import { join } from 'node:path';
import { WORK, query } from './lib/chain.mjs';
import { PACKAGES, paths, writePackage } from './lib/package.mjs';

const ONYX = {
  chainId: 'onyx-1',
  rpc: 'https://rpc.onyx.testnets.gno.land:443',
  gnoweb: 'https://onyx.testnets.gno.land',
  faucet: 'https://faucet.gno.land/',
};

const LIBRARIES = ['p/nt/avl/v0', 'p/nt/seqid/v0', 'p/nt/grc721/v0', 'p/nt/grc20/v0', 'r/nt/grc20reg/v0'];

// Gas measured by publishing the same sources on the local chain, plus headroom.
const GAS = { backed: 130_000_000, tidetoken: 40_000_000, backstage: 35_000_000 };

const [command, address] = process.argv.slice(2);
const isAddress = (a) => /^g1[a-z0-9]{38}$/.test(a ?? '');

async function exists(pkg) {
  try {
    await query('vm/qfile', pkg, ONYX.rpc);
    return true;
  } catch {
    return false;
  }
}

async function status() {
  const res = await fetch(`${ONYX.rpc}/status`).then((r) => r.json());
  const info = res.result;
  console.log(`chain    ${info.node_info.network} (expected ${ONYX.chainId})`);
  console.log(`height   ${info.sync_info.latest_block_height} at ${info.sync_info.latest_block_time}`);
  for (const lib of LIBRARIES) console.log(`${(await exists(`gno.land/${lib}`)) ? 'found  ' : 'MISSING'}  gno.land/${lib}`);
  if (!isAddress(address)) return;
  for (const [name, pkg] of Object.entries(paths(address))) console.log(`${(await exists(pkg)) ? 'published ' : 'free      '} ${name}: ${pkg}`);
}

function plan() {
  if (!isAddress(address)) throw new Error('give the test account address: node scripts/onyx.mjs plan g1...');
  const out = join(WORK, 'onyx', 'pkg');
  const pkgs = paths(address);
  console.log(`# Publish to ${ONYX.chainId}. Each command asks for the key's password.`);
  console.log(`# Faucet: ${ONYX.faucet}\n`);
  for (const name of PACKAGES) {
    const dir = join(out, name);
    for (const f of writePackage(name, address, dir)) console.log(`# ${name}/${f.file}  ${f.bytes} bytes  sha256 ${f.sha256.slice(0, 16)}…`);
    console.log([
      'gnokey maketx addpkg',
      `-pkgpath ${pkgs[name]}`,
      `-pkgdir "${dir}"`,
      `-gas-fee ${GAS[name] / 1000}ugnot -gas-wanted ${GAS[name]}`,
      '-max-deposit 200000000ugnot',
      `-broadcast -chainid ${ONYX.chainId} -remote ${ONYX.rpc}`,
      '<key-name>\n',
    ].join(' '));
  }
  console.log('# Then check what was published:');
  console.log(`node scripts/onyx.mjs status ${address}`);
  console.log(`# ${ONYX.gnoweb}/${pkgs.backed.replace('gno.land/', '')}\n`);
  console.log('# Web build against it (web/.env.production.local):');
  console.log(`VITE_REALM_PATH=${pkgs.backed}`);
}

if (command === 'status') await status();
else if (command === 'plan') plan();
else console.log('usage: node scripts/onyx.mjs status [g1address] | plan <g1address>');
