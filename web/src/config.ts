// Where the app reads and signs. Onyx is the default; the development server
// supplies the local chain's values. Nothing here is secret.
const env = import.meta.env ?? ({} as ImportMetaEnv); // tests run without Vite

export interface Account {
  name: string;
  address: string;
}

export const CONFIG = {
  chainId: env.VITE_CHAIN_ID || 'onyx-1',
  chainName: env.VITE_CHAIN_NAME || 'Onyx testnet',
  rpc: env.VITE_RPC_URL || 'https://rpc.onyx.testnets.gno.land:443',
  gnoweb: env.VITE_GNOWEB_URL || 'https://onyx.testnets.gno.land',
  realm: env.VITE_REALM_PATH || 'gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/backed', // the Onyx deployment
  devSigner: false, // local chain only, see vite.config.ts
  demo: env.VITE_DEMO === '1', // read-only preview of a snapshot: nothing is signed
};

/** Who made this, shown in the footer. The one place a name may be written. */
export const CREDIT = '';

/** The realms published beside the main one, in the same namespace. */
export const sibling = (name: 'backed' | 'tidetoken' | 'backstage') => CONFIG.realm.replace(/[^/]+$/, name);

/** The preview's stored answers, by the query that would have asked the node. */
export const snapshot: { answers: Record<string, unknown> } = { answers: {} };

async function loadSnapshot(): Promise<Account[]> {
  try {
    const s = await (await fetch('snapshot.json')).json();
    Object.assign(CONFIG, { chainId: s.chainId, chainName: 'Local test chain', rpc: '', gnoweb: '', realm: s.pkg, devSigner: true });
    snapshot.answers = s.answers;
    return s.accounts;
  } catch {
    return [];
  }
}

/** In development the dev server knows the realm path and the test accounts. */
export async function loadDevConfig(): Promise<Account[]> {
  if (CONFIG.demo) return loadSnapshot();
  if (!env.DEV) return [];
  try {
    const res = await fetch('/__dev/state');
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) return [];
    const s = await res.json();
    Object.assign(CONFIG, { chainId: s.chainId, chainName: 'Local test chain', rpc: s.rpc, gnoweb: '', realm: s.pkg, devSigner: true });
    return s.accounts;
  } catch {
    return [];
  }
}

/** Gas asked for each call, above what the local chain measured. */
export const GAS: Record<string, number> = {
  CreateCampaign: 90_000_000,
  Back: 90_000_000,
  Donate: 70_000_000,
  Finalize: 50_000_000,
  Withdraw: 60_000_000,
  Refund: 70_000_000,
  PostUpdate: 60_000_000,
  FundMatch: 60_000_000,
  ReclaimMatch: 60_000_000,
  OpenDrop: 100_000_000,
  ClaimDrop: 90_000_000,
  ReclaimDrop: 70_000_000,
  TransferPass: 60_000_000,
  Faucet: 50_000_000,
  Approve: 50_000_000,
  Sign: 60_000_000,
};
/** Onyx gas price: 1 ugnot per 1000 gas. */
export const feeFor = (func: string) => Math.ceil((GAS[func] ?? 60_000_000) / 1000);
