import assert from 'node:assert/strict';
import test from 'node:test';
import { parseWall, reasonOf } from '../src/chain.ts';
import { feeFor, sibling, CONFIG } from '../src/config.ts';
import { checkDraft, tierSpec, type Draft } from '../src/draft.ts';
import { gnot, percent, rule, timeLeft } from '../src/format.ts';
import { href, parse } from '../src/router.ts';
import { dataVersion, fetchKey } from '../src/store.ts';

test('amounts are written in GNOT', () => {
  assert.equal(gnot(20_000_000), '20');
  assert.equal(gnot(1_365_000_000), '1,365');
  assert.equal(gnot(100_000), '0.1');
});

test('progress counts the sponsor match and rounds down', () => {
  assert.equal(percent({ raised: 765, matched: 600, goal: 5000 }), 27);
  assert.equal(percent({ raised: 999, matched: 0, goal: 1000 }), 99);
});

test('time left reads in days, hours, minutes, then seconds', () => {
  assert.equal(timeLeft(1_000_000, 1_000_000), 'Closed');
  assert.equal(timeLeft(1_000_000 + 3 * 86400, 1_000_000), '3 days left');
  assert.equal(timeLeft(1_000_000 + 3660, 1_000_000), '1 h 1 min left');
  assert.equal(timeLeft(1_000_000 + 42, 1_000_000), '42 s left');
});

test('each model states what happens to the money', () => {
  assert.match(rule({ model: 'goal', deadline: 0 }), /take it back/);
  assert.match(rule({ model: 'flexible', deadline: 0 }), /no refund/);
  assert.match(rule({ model: 'charity', deadline: 0 }), /no reward or return/);
  // once a campaign has closed, the page says what happened, not what might
  assert.match(rule({ model: 'goal', deadline: 0, state: 'funded' }), /goal was met/);
  assert.match(rule({ model: 'goal', deadline: 0, state: 'failed' }), /take its GNOT back/);
  assert.match(rule({ model: 'goal', deadline: 0, state: 'live' }), /take it back/);
});

test('routes', () => {
  assert.deepEqual(parse('#/c/12'), { name: 'campaign', id: 12 });
  assert.deepEqual(parse('#/passes'), { name: 'passes' });
  assert.deepEqual(parse('#/c/abc'), { name: 'explore' });
  assert.equal(href({ name: 'campaign', id: 3 }), '#/c/3');
});

test('the reason of a failed call is the last panic', () => {
  assert.equal(reasonOf({ Log: 'x\npanic: first\nmore\npanic: this pass has already claimed\n' }), 'this pass has already claimed');
  assert.equal(reasonOf(undefined), 'The chain gave no reason.');
});

const draft = (over: Partial<Draft> = {}): Draft => ({
  model: 'goal', title: 'Quiet Radio', summary: 'A mesh radio.', story: 'Two radios, one valley.', category: 'startup',
  art: 'field-notes', goal: '1200', duration: 86400, recipient: '', website: '', roadmap: '',
  tiers: [
    { name: 'Listener', price: '15', supply: '', perks: 'Build notes' },
    { name: 'Walker', price: '60.5', supply: '50', perks: 'One radio' },
  ],
  ...over,
});

test('a sound draft passes, and tiers are written the way the realm reads them', () => {
  assert.deepEqual(checkDraft(draft()), {});
  assert.equal(tierSpec(draft().tiers), 'Listener|15000000|0|Build notes\nWalker|60500000|50|One radio');
});

test('a draft the realm would refuse is stopped before signing', () => {
  const bad = checkDraft(draft({
    title: ' ', goal: '0', recipient: 'g1short', website: 'http://example.org',
    tiers: [
      { name: 'A|B', price: '20', supply: '', perks: 'x' },
      { name: 'Walker', price: '20', supply: '20000', perks: '' },
    ],
  }));
  assert.deepEqual(Object.keys(bad).sort(), ['goal', 'name0', 'perks1', 'price1', 'recipient', 'supply1', 'title', 'website']);
});

test('the members wall is read from the second realm', () => {
  const by = `g1${'q'.repeat(38)}`;
  assert.deepEqual(parseWall(`# Backstage\n\n- Campaign 3: See you there — ${by}\n- not a note\n`), [{ campaign: 3, line: 'See you there', by }]);
  assert.deepEqual(parseWall('# Backstage\n\nNobody has signed yet.\n'), []);
});

test('sibling realms share the namespace, and fees follow gas', () => {
  CONFIG.realm = 'gno.land/r/g1abc/backed';
  assert.equal(sibling('tidetoken'), 'gno.land/r/g1abc/tidetoken');
  assert.equal(feeFor('Back'), 90_000);
});

test('a read asked before a transaction is not reused after it', async () => {
  let release = (_: string) => {};
  const before = fetchKey('drop', () => new Promise<string>((r) => { release = r; }));
  dataVersion.set((n) => n + 1); // the signature is confirmed while the old read is still on its way
  const after = fetchKey('drop', async () => '2 of 5');
  assert.notEqual(after, before);
  assert.equal(await after, '2 of 5');
  release('1 of 5');
  await before;
  assert.equal(await fetchKey('drop', async () => '2 of 5'), '2 of 5');
});
