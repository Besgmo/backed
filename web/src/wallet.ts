// One wallet and one transaction at a time.
//
// wallet.phase: idle | missing | connecting | ready | wrongNetwork
// tx.phase:     idle | review | signing | pending | confirmed | rejected | failed
//
// Success is shown only after the transaction is in a block without an error.
// The app never asks for a key or a recovery phrase.
import { lookupTx, reasonOf, txHash } from './chain';
import { CONFIG, GAS, feeFor, sibling, type Account } from './config';
import { createStore, dataVersion } from './store';

export interface WalletState {
  phase: 'idle' | 'missing' | 'connecting' | 'ready' | 'wrongNetwork';
  address: string;
  chainId: string;
  message: string;
  account?: string; // local test account name
}

export interface Call {
  realm: 'backed' | 'tidetoken' | 'backstage';
  func: string;
  args: (string | number)[];
  send?: number; // ugnot sent with the call
}

/** What is about to be signed, in words and in arguments. */
export interface Intent {
  calls: Call[];
  title: string;
  lines: [string, string][]; // facts shown before signing
  note: string;
  action: string; // button label
  done: string;
  pass?: { tier: number; tierName: string; title: string; edition: number; amount: number; supply: number };
  onDone?: (result: string) => void;
  /** Where to go from the success screen; `result` is what the call returned. */
  next?: (result: string) => { label: string; href: string };
}

export interface TxState {
  phase: 'idle' | 'review' | 'signing' | 'pending' | 'confirmed' | 'rejected' | 'failed';
  intent: Intent | null;
  hash: string;
  height: number;
  reason: string;
  result: string;
}

export const walletStore = createStore<WalletState>({ phase: 'idle', address: '', chainId: '', message: '' });
export const txStore = createStore<TxState>({ phase: 'idle', intent: null, hash: '', height: 0, reason: '', result: '' });
export const devAccounts = createStore<Account[]>([]);

declare global {
  interface Window {
    adena?: any;
  }
}

const DEV_KEY = 'backed.testAccount';

export function initWallet() {
  if (CONFIG.devSigner) {
    selectDevAccount(localStorage.getItem(DEV_KEY) ?? 'ada', false);
    return;
  }
  window.adena?.On?.('changedAccount', () => void refreshAccount());
  window.adena?.On?.('changedNetwork', () => void refreshAccount());
}

export function selectDevAccount(name: string, remember = true) {
  const found = devAccounts.get().find((a) => a.name === name);
  if (!found) return;
  if (remember) localStorage.setItem(DEV_KEY, name);
  walletStore.set({ phase: 'ready', address: found.address, chainId: CONFIG.chainId, message: '', account: name });
  dataVersion.set((n) => n + 1);
}

export function disconnect() {
  walletStore.set({ phase: 'idle', address: '', chainId: '', message: '' });
}

async function refreshAccount() {
  const res = await window.adena?.GetAccount();
  const address: string = res?.data?.address ?? '';
  const chainId: string = res?.data?.chainId ?? '';
  if (res?.status === 'failure' || !/^g1[0-9a-z]{38}$/.test(address)) {
    walletStore.set({ phase: 'idle', address: '', chainId: '', message: res?.message ?? '' });
    return false;
  }
  const right = chainId === CONFIG.chainId;
  walletStore.set({ phase: right ? 'ready' : 'wrongNetwork', address, chainId, message: '' });
  return right;
}

export async function connect(): Promise<boolean> {
  if (CONFIG.devSigner) {
    if (walletStore.get().phase !== 'ready') selectDevAccount('ada');
    return true;
  }
  if (!window.adena) {
    walletStore.set({ phase: 'missing', address: '', chainId: '', message: 'Adena was not found in this browser.' });
    return false;
  }
  walletStore.set({ phase: 'connecting', address: '', chainId: '', message: '' });
  try {
    const res = await window.adena.AddEstablish('Backed');
    if (res?.status === 'failure' && res.type !== 'ALREADY_CONNECTED') {
      walletStore.set({ phase: 'idle', address: '', chainId: '', message: res.type === 'CONNECTION_REJECTED' ? 'You declined the connection in Adena.' : res.message || 'Adena did not connect.' });
      return false;
    }
    return await refreshAccount();
  } catch {
    walletStore.set({ phase: 'idle', address: '', chainId: '', message: 'Adena did not answer.' });
    return false;
  }
}

/** Asks Adena to change network. Adena shows its own confirmation. */
export async function switchNetwork() {
  const a = window.adena;
  if (!a) return;
  const res = await a.SwitchNetwork(CONFIG.chainId);
  if (res?.status === 'failure' && res.type === 'UNADDED_NETWORK') {
    await a.AddNetwork({ chainId: CONFIG.chainId, chainName: CONFIG.chainName, rpcUrl: CONFIG.rpc });
    await a.SwitchNetwork(CONFIG.chainId);
  }
  await refreshAccount();
}

/** Opens the review sheet. Nothing is signed until the person confirms there. */
export function propose(intent: Intent) {
  txStore.set({ phase: 'review', intent, hash: '', height: 0, reason: '', result: '' });
}

export function closeTx() {
  const { phase } = txStore.get();
  if (phase === 'signing' || phase === 'pending') return;
  txStore.set({ phase: 'idle', intent: null, hash: '', height: 0, reason: '', result: '' });
}

export const feeOf = (intent: Intent) => intent.calls.reduce((sum, c) => sum + feeFor(c.func), 0);

const set = (patch: Partial<TxState>) => txStore.set((s) => ({ ...s, ...patch }));

export async function sign() {
  const intent = txStore.get().intent;
  if (!intent) return;
  if (CONFIG.demo) {
    set({ phase: 'failed', reason: 'This is a read-only preview: nothing can be signed here.' });
    return;
  }
  if (walletStore.get().phase !== 'ready' && !(await connect())) return;
  set({ phase: 'signing', reason: '' });
  try {
    if (CONFIG.devSigner) await signWithTestKey(intent);
    else await signWithAdena(intent);
    if (txStore.get().phase === 'confirmed') intent.onDone?.(txStore.get().result);
  } catch (e) {
    set({ phase: 'failed', reason: e instanceof Error ? e.message : 'The call failed.' });
  }
  dataVersion.set((n) => n + 1);
}

async function signWithTestKey(intent: Intent) {
  set({ phase: 'pending' });
  for (const c of intent.calls) {
    const res = await fetch('/__dev/call', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ account: walletStore.get().account, realm: c.realm, func: c.func, args: c.args.map(String), send: c.send ?? 0, gas: GAS[c.func] }),
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || 'The local signer failed.');
    if (!out.ok) {
      set({ phase: 'failed', hash: out.hash, reason: plainReason(out.reason) });
      return;
    }
    set({ hash: out.hash, height: out.height, result: out.ret });
  }
  set({ phase: 'confirmed' });
}

/** All calls of an intent go in one transaction: they succeed or fail together. */
async function signWithAdena(intent: Intent) {
  if (!(await refreshAccount())) {
    set({ phase: 'review' }); // the network is checked again at the moment of signing
    return;
  }
  const caller = walletStore.get().address;
  const res = await window.adena.DoContract({
    messages: intent.calls.map((c) => ({
      type: '/vm.m_call',
      value: { caller, send: c.send ? `${c.send}ugnot` : '', pkg_path: sibling(c.realm), func: c.func, args: c.args.map(String) },
    })),
    gasFee: feeOf(intent),
    gasWanted: intent.calls.reduce((sum, c) => sum + (GAS[c.func] ?? 60_000_000), 0),
  });
  const hash = txHash(res?.data?.hash ?? '');
  if (res?.status === 'failure') {
    if (res.type === 'TRANSACTION_REJECTED') set({ phase: 'rejected' });
    else set({ phase: 'failed', hash, reason: plainReason(reasonOf(res.data?.deliver_tx?.ResponseBase) || res.message) });
    return;
  }
  let delivered = res?.data?.deliver_tx?.ResponseBase;
  let height = Number(res?.data?.height ?? 0);
  if (!height) {
    // Adena answered with the hash alone: nothing is a success until its block is read.
    if (!hash) throw new Error('Adena sent the call but gave no transaction hash.');
    set({ phase: 'pending', hash });
    ({ height, base: delivered } = await inBlock(hash));
  }
  if (delivered?.Error) {
    set({ phase: 'failed', hash, height, reason: plainReason(reasonOf(delivered)) });
    return;
  }
  const result = /\((\d+) uint64\)/.exec(atob(delivered?.Data || ''))?.[1] ?? '';
  set({ phase: 'confirmed', hash, height, result });
}

async function inBlock(hash: string) {
  const started = Date.now();
  while (Date.now() - started < 120_000) {
    const found = await lookupTx(hash).catch(() => null);
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error('No block after two minutes. Look the hash up on gnoweb before trying again.');
}

function plainReason(reason: string): string {
  const r = reason || 'The chain refused the call.';
  if (/insufficient (funds|coins)/i.test(r)) return 'Not enough test GNOT for the amount and the fee.';
  return r.charAt(0).toUpperCase() + r.slice(1);
}
