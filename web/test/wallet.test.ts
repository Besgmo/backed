// What the app does with the answers of Adena and of the node, against stand-ins
// for both. It is not a run with the real wallet.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { CONFIG } from '../src/config.ts';
import { propose, sign, txStore, walletStore, type Intent } from '../src/wallet.ts';

const me = `g1${'q'.repeat(38)}`;
const intent: Intent = { calls: [{ realm: 'backed', func: 'Withdraw', args: [1] }], title: 'Pay out', lines: [], note: '', action: 'Sign', done: 'Paid.' };
// what Adena answered on Onyx: the hash alone, in hex. The node takes the same bytes in base64.
const hex = '8217047dc19c42049b4eb3c434d394bc7a5b11467fd9765f44ad61fdbf3c0b9e';
const base64 = 'ghcEfcGcQgSbTrPENNOUvHpbEUZ/2XZfRK1h/b88C54=';

function adena(contract: object) {
  (globalThis as any).window = {
    adena: {
      GetAccount: async () => ({ status: 'success', data: { address: me, chainId: CONFIG.chainId } }),
      DoContract: async () => contract,
    },
  };
}

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
const included = (base: object) => ({ result: { height: '42', tx_result: { ResponseBase: base } } });
const waiting = { error: { code: -32603, message: 'Internal error', data: 'Could not find tx result for hash #0101' } };

beforeEach(() => {
  CONFIG.devSigner = false;
  CONFIG.demo = false;
  walletStore.set({ phase: 'ready', address: me, chainId: CONFIG.chainId, message: '' });
});

test('a hash alone is not a success: the block is looked up first', async () => {
  adena({ status: 'success', data: { hash: hex } });
  const asked: string[] = [];
  const seen: string[] = [];
  globalThis.fetch = async (_url, init) => {
    asked.push(JSON.parse(String(init?.body)).params.hash);
    return json(asked.length === 1 ? waiting : included({ Data: btoa('(7 uint64)') }));
  };
  propose(intent);
  const stop = txStore.subscribe(() => seen.push(txStore.get().phase));
  await sign();
  stop();
  assert.deepEqual(seen, ['signing', 'pending', 'confirmed']);
  assert.deepEqual(asked, [base64, base64]);
  assert.equal(txStore.get().height, 42);
  assert.equal(txStore.get().hash, base64);
  assert.equal(txStore.get().result, '7');
});

test('a call the realm refused in the block is a failure with its reason', async () => {
  adena({ status: 'success', data: { hash: hex } });
  globalThis.fetch = async () => json(included({ Error: {}, Log: 'panic: only the creator can withdraw\n' }));
  propose(intent);
  await sign();
  assert.equal(txStore.get().phase, 'failed');
  assert.match(txStore.get().reason, /Only the creator/);
});

test('an answer that already carries the block is used as it is', async () => {
  adena({ status: 'success', data: { hash: base64, height: '9', deliver_tx: { ResponseBase: { Data: btoa('(3 uint64)') } } } });
  globalThis.fetch = async () => { throw new Error('the node was not to be asked'); };
  propose(intent);
  await sign();
  assert.equal(txStore.get().phase, 'confirmed');
  assert.equal(txStore.get().height, 9);
  assert.equal(txStore.get().result, '3');
});
