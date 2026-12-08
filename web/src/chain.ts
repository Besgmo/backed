// Reads go to the node's vm/qeval query: the realm is the source of truth.
import { CONFIG, sibling, snapshot } from './config';
import type { Campaign, Recent, Stats, Summary, Wallet } from './types';

export class ChainError extends Error {}

const toBase64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const fromBase64 = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

async function abci(path: string, data: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(CONFIG.rpc, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'abci_query', params: { path, data: toBase64(data), height: '0', prove: false } }),
    });
  } catch {
    throw new ChainError(`The ${CONFIG.chainName} node could not be reached.`);
  }
  if (!res.ok) throw new ChainError(`The ${CONFIG.chainName} node answered ${res.status}.`);
  const base = (await res.json())?.result?.response?.ResponseBase;
  if (!base) throw new ChainError('The node did not answer the query.');
  if (base.Error) throw new ChainError(reasonOf(base));
  return fromBase64(base.Data ?? '');
}

/** The panic text of a failed query or transaction. */
export function reasonOf(base: any): string {
  const text = [base?.Log, base?.Error?.Message, typeof base?.Error === 'string' ? base.Error : ''].filter(Boolean).join('\n');
  const panics = [...text.matchAll(/panic:\s*([^\n]+)/g)];
  if (panics.length) return panics[panics.length - 1][1].trim();
  return text.split('\n').find(Boolean)?.slice(0, 200) || 'The chain gave no reason.';
}

/** A transaction hash as the node takes it. Adena can give it in hex, the lookup wants base64. */
export const txHash = (hash: string) =>
  /^[0-9a-f]{64}$/i.test(hash) ? btoa(String.fromCharCode(...hash.match(/../g)!.map((pair) => parseInt(pair, 16)))) : hash;

/** A transaction by base64 hash: null while it is not in a block yet. */
export async function lookupTx(hash: string): Promise<{ height: number; base: any } | null> {
  const res = await fetch(CONFIG.rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tx', params: { hash } }),
  });
  const r = (await res.json())?.result;
  return r ? { height: Number(r.height), base: r.tx_result?.ResponseBase ?? r.deliver_tx?.ResponseBase ?? {} } : null;
}

async function json<T>(expr: string): Promise<T> {
  if (!CONFIG.realm) throw new ChainError('The realm is not published yet.');
  if (CONFIG.demo) {
    const stored = snapshot.answers[expr];
    if (stored === undefined) throw new ChainError('This page is not part of the read-only preview.');
    return structuredClone(stored) as T;
  }
  const text = (await abci('vm/qeval', `${CONFIG.realm}.${expr}`)).trim();
  const m = /^\(("(?:[^"\\]|\\.)*") string\)$/s.exec(text);
  if (!m) throw new ChainError('The realm answered in a form this page does not read.');
  return JSON.parse(JSON.parse(m[1])) as T;
}

/** One value of a qeval answer, e.g. `(true bool)` or `("text" string)`. */
async function value(realm: string, expr: string): Promise<string> {
  if (CONFIG.demo) return String(snapshot.answers[`${realm}.${expr}`] ?? '');
  const text = (await abci('vm/qeval', `${realm}.${expr}`)).trim();
  const m = /^\((.*) [a-z0-9]+\)$/s.exec(text);
  if (!m) throw new ChainError('The realm answered in a form this page does not read.');
  return m[1].startsWith('"') ? (JSON.parse(m[1]) as string) : m[1];
}

export interface Note { campaign: number; line: string; by: string }

/** The members' wall of the independent backstage realm, read from its Render. */
export function parseWall(markdown: string): Note[] {
  return [...markdown.matchAll(/^- Campaign (\d+): (.*) — (g1[0-9a-z]{38})$/gm)].map((m) => ({ campaign: Number(m[1]), line: m[2], by: m[3] }));
}

export const chain = {
  stats: () => json<Stats>('StatsJSON()'),
  list: () => json<{ total: number; time: number; items: Summary[] }>('ListJSON(0, 24)'),
  campaign: (id: number) => json<Campaign>(`CampaignJSON(${Math.trunc(id)})`),
  recent: () => json<{ items: Recent[] }>('RecentJSON(16)'),
  wallet: (address: string) => json<Wallet>(`WalletJSON(${JSON.stringify(address)})`),
  /** The picture the realm itself draws for a pass. */
  async passSvg(id: number): Promise<string> {
    const expr = `PassSVG(${Math.trunc(id)})`;
    if (CONFIG.demo) return String(snapshot.answers[expr] ?? '');
    const m = /^\(("(?:[^"\\]|\\.)*") string\)$/s.exec((await abci('vm/qeval', `${CONFIG.realm}.${expr}`)).trim());
    return m ? (JSON.parse(m[1]) as string) : '';
  },
  /** Test TIDE: what an address holds, and whether it has used the faucet. */
  async tide(address: string): Promise<{ balance: number; drawn: boolean }> {
    const token = sibling('tidetoken');
    const [balance, drawn] = await Promise.all([
      value(token, `BalanceOf(${JSON.stringify(address)})`),
      value(token, `HasUsedFaucet(${JSON.stringify(address)})`),
    ]);
    return { balance: Number(balance) || 0, drawn: drawn === 'true' };
  },
  async wall(): Promise<Note[]> {
    return parseWall(await value(sibling('backstage'), 'Render("")'));
  },
  async canSign(address: string, campaign: number): Promise<boolean> {
    return (await value(sibling('backstage'), `CanSign(${JSON.stringify(address)}, ${Math.trunc(campaign)})`)) === 'true';
  },
  async balance(address: string): Promise<number> {
    if (CONFIG.demo) return 0;
    return Number((await abci(`bank/balances/${address}`, '')).match(/(\d+)ugnot/)?.[1] ?? 0);
  },
};
