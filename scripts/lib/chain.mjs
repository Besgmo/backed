// A throwaway local chain driven with gnokey. Test accounts only: their keys
// live outside the repository, have an empty password and exist nowhere else.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const WORK = process.env.BACKED_WORK || join(homedir(), 'backed-work');
export const GNOROOT = process.env.GNOROOT || join(WORK, 'tc', 'gno');

const exe = (name) => {
  const local = join(WORK, 'tc', 'bin', process.platform === 'win32' ? `${name}.exe` : name);
  return existsSync(local) ? local : name; // otherwise from PATH
};
export const GNOKEY = exe('gnokey');
export const GNOLAND = exe('gnoland');

export const RUN = join(WORK, 'localnet');
export const GNOHOME = join(RUN, 'keys');
export const STATE_FILE = join(RUN, 'state.json');
export const RPC_PORT = Number(process.env.BACKED_RPC_PORT || 26757);
export const RPC = `http://127.0.0.1:${RPC_PORT}`;
export const CHAIN_ID = 'dev';

/** deployer publishes; maker, studio and press run campaigns; ada, bo and cy back them. */
export const ACCOUNTS = ['deployer', 'maker', 'studio', 'press', 'shelter', 'sponsor', 'ada', 'bo', 'cy'];

export const GNOT = 1_000_000;

export function run(cmd, args, { input = '', cwd, timeout = 180000 } = {}) {
  return new Promise((resolve) => {
    const child = execFile(cmd, args, { cwd, timeout, maxBuffer: 16 << 20, env: { ...process.env, GNOHOME, GNOROOT } },
      (error, stdout, stderr) => resolve({ code: error ? error.code ?? 1 : 0, out: `${stdout}${stderr}` }));
    child.stdin.end(input);
  });
}

const gnokey = (args, input) => run(GNOKEY, args, { input });

export async function keys() {
  const { out } = await gnokey(['list']);
  const found = {};
  for (const m of out.matchAll(/^\d+\.\s+(\S+)\s+\(local\)\s+-\s+addr:\s+(g1[a-z0-9]+)/gm)) found[m[1]] = m[2];
  return found;
}

export async function ensureKeys() {
  mkdirSync(GNOHOME, { recursive: true });
  let have = await keys();
  for (const name of ACCOUNTS) {
    if (have[name]) continue;
    const r = await gnokey(['add', '--insecure-password-stdin', '--nobackup', name], '\n\n');
    if (r.code) throw new Error(`gnokey add ${name}: ${r.out}`);
  }
  have = await keys();
  for (const name of ACCOUNTS) if (!have[name]) throw new Error(`no key for ${name}`);
  return have;
}

export const state = () => JSON.parse(readFileSync(STATE_FILE, 'utf8'));
export const saveState = (s) => writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));

/** The reason inside gnokey's failure output. */
export function reason(out) {
  const msg = out.match(/--= Error =--[\s\S]*?Data:\s*(.+)$/m)?.[1];
  const panic = [...out.matchAll(/(?:panic|aborted)[:\s]+"?([^"\n]+)"?/gi)].map((m) => m[1].trim()).at(-1);
  return (panic || msg || out.split('\n').find((l) => l.trim()) || 'unknown error').slice(0, 300);
}

/** One signed call. Resolves { ok, hash, height, gasUsed, ret, reason, cost, out }. */
export async function call(account, pkg, func, args = [], { send = 0, gas = 60_000_000 } = {}) {
  const argv = ['maketx', 'call', '-pkgpath', pkg, '-func', func];
  if (send) argv.push('-send', `${send}ugnot`);
  for (const a of args) argv.push('-args', String(a));
  argv.push('-gas-fee', `${Math.ceil(gas / 1000)}ugnot`, '-gas-wanted', String(gas), '-broadcast',
    '-chainid', CHAIN_ID, '-remote', RPC, '-insecure-password-stdin', account);
  const { out } = await gnokey(argv, '\n');
  const ok = /^OK!/m.test(out);
  return {
    ok,
    out,
    hash: out.match(/TX HASH:\s+(\S+)/)?.[1] ?? '',
    height: Number(out.match(/HEIGHT:\s+(\d+)/)?.[1] ?? 0),
    gasUsed: Number(out.match(/GAS USED:\s+(\d+)/)?.[1] ?? 0),
    cost: out.match(/TOTAL TX COST:\s+(.+)$/m)?.[1]?.trim() ?? '',
    ret: out.match(/^\((\d+) (?:u?int(?:64)?)\)/m)?.[1] ?? '',
    reason: ok ? '' : reason(out),
  };
}

/** Like call, but a refusal stops the script. */
export async function must(account, pkg, func, args, opts) {
  const r = await call(account, pkg, func, args, opts);
  if (!r.ok) throw new Error(`${account} ${func}(${(args || []).join(', ').slice(0, 120)}): ${r.reason}\n${r.out.slice(0, 1500)}`);
  return r;
}

export async function addpkg(account, pkg, dir, { gas = 400_000_000 } = {}) {
  const { out } = await gnokey(['maketx', 'addpkg', '-pkgpath', pkg, '-pkgdir', dir,
    '-gas-fee', `${Math.ceil(gas / 1000)}ugnot`, '-gas-wanted', String(gas), '-max-deposit', '200000000ugnot',
    '-broadcast', '-chainid', CHAIN_ID, '-remote', RPC, '-insecure-password-stdin', account], '\n');
  return { ok: /^OK!/m.test(out), out, hash: out.match(/TX HASH:\s+(\S+)/)?.[1] ?? '', gasUsed: Number(out.match(/GAS USED:\s+(\d+)/)?.[1] ?? 0) };
}

async function rpc(method, params, remote = RPC) {
  const res = await fetch(remote, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  return res.json();
}

export async function query(path, data, remote = RPC) {
  const j = await rpc('abci_query', { path, data: Buffer.from(data).toString('base64'), height: '0', prove: false }, remote);
  const base = j?.result?.response?.ResponseBase;
  if (!base || base.Error) throw new Error(`query ${path} ${data}: ${base?.Log?.slice(0, 600) || JSON.stringify(j).slice(0, 600)}`);
  return Buffer.from(base.Data ?? '', 'base64').toString('utf8');
}

/** A realm read function that returns a JSON string. */
export async function read(pkg, expr) {
  const text = await query('vm/qeval', `${pkg}.${expr}`);
  const m = /^\(("(?:[^"\\]|\\.)*") string\)$/s.exec(text.trim());
  if (!m) throw new Error(`unexpected answer to ${expr}: ${text.slice(0, 200)}`);
  return JSON.parse(JSON.parse(m[1]));
}

export async function balance(addr) {
  const text = await query(`bank/balances/${addr}`, '');
  return Number(text.match(/(\d+)ugnot/)?.[1] ?? 0);
}

export async function waitForNode(ms = 900000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const j = await rpc('status', {});
      if (Number(j?.result?.sync_info?.latest_block_height) > 1) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('the local node did not come up');
}
