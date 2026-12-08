// The claim center: what is waiting for you, then every pass you hold.
import { useEffect, useState } from 'react';
import { chain } from '../chain';
import { CONFIG } from '../config';
import { day, gnot, short, tokens } from '../format';
import { SKINS, type Face } from '../pass/paint';
import { PassView } from '../pass/PassView';
import { useRead, useStore } from '../store';
import type { Reward, Wallet, WalletPass } from '../types';
import { Button, CountUp, Icon, Notice, Reveal } from '../ui';
import { connect, propose, txStore, walletStore } from '../wallet';

const face = (p: WalletPass): Face => ({
  tier: p.tier,
  tierName: p.tierName,
  title: p.title,
  edition: `No. ${p.edition}${p.supply ? ` of ${p.supply}` : ''}`,
  amount: `${gnot(p.amount)} GNOT`,
  foot: `Pass ${p.id} · block ${p.height}`,
  perks: p.perks,
  stamp: p.status === 'refunded' ? 'Refunded' : undefined,
});

const holesOf = (p: WalletPass) => p.rewards.filter((r) => r.state === 'claimed').length;

/** Holes appear once the signing sheet is out of the way, so the punch is seen. */
function usePunch(count: number) {
  const idle = useStore(txStore).phase === 'idle';
  const [shown, setShown] = useState(count);
  useEffect(() => {
    if (!idle || shown === count) return;
    const t = setTimeout(() => setShown(count), 420);
    return () => clearTimeout(t);
  }, [count, idle, shown]);
  return shown;
}

const refund = (passes: WalletPass[]) => {
  const sum = passes.reduce((s, p) => s + p.amount, 0);
  propose({
    calls: passes.map((p) => ({ realm: 'backed' as const, func: 'Refund', args: [p.id] })),
    title: passes.length > 1 ? `Take back ${passes.length} pledges` : `Take back your pledge to ${passes[0].title}`,
    lines: [['You receive', `${gnot(sum)} GNOT`], ['Passes', passes.map((p) => `${p.tierName} No. ${p.edition}`).join(', ')]],
    note: 'The goal was missed, so the realm still holds your GNOT. The pass stays with its holder, stamped as refunded.',
    action: `Sign and take back ${gnot(sum)} GNOT`,
    done: `${gnot(sum)} GNOT is back with you`,
  });
};

function ClaimCard({ pass, reward }: { pass: WalletPass; reward: Reward }) {
  const holes = usePunch(holesOf(pass));
  const campaign = useRead(`campaign:${pass.campaign}`, () => chain.campaign(pass.campaign));
  const drop = campaign.data?.dropList.find((d) => d.id === reward.drop);
  const done = reward.state === 'claimed';
  const amount = `${tokens(reward.amount, reward.decimals)} ${reward.symbol}`;
  // On a phone the table starts closed, so that the whole claim ends above the tab bar.
  const [narrow] = useState(() => matchMedia('(max-width: 760px)').matches);
  return (
    <article className={`claim${done ? ' claimed' : ''}`}>
      <PassView face={face(pass)} holes={holes} float={!done} className="claim-pass" />
      <div className="claim-words">
        <p className="claim-amount">{tokens(reward.amount, reward.decimals)}<span>{reward.symbol} {done ? 'claimed' : 'to claim'}</span></p>
        <p>
          {reward.title}, from <a href={`#/c/${pass.campaign}`}>{pass.title}</a>.
          {done ? ' It is in your wallet.' : ` Open until ${day(reward.deadline)}.`}
        </p>
        {done ? (
          <p className="claim-done"><Icon name="check" />Claimed with this pass</p>
        ) : (
          <>
            <Button kind="money" big onClick={() => propose({
              calls: [{ realm: 'backed', func: 'ClaimDrop', args: [reward.drop, pass.id] }],
              title: `Claim ${amount}`,
              lines: [['With pass', `${pass.tierName} No. ${pass.edition}`], ['Reward', reward.title], ['You receive', amount]],
              note: 'Each pass claims a drop once. Claiming does not use the pass up: it stays yours.',
              action: `Sign and claim`,
              done: `${amount} is yours`,
            })}>Claim {amount}</Button>
            <p className="fine">Claiming punches the card once. The pass stays yours.</p>
          </>
        )}
      </div>
      {drop && campaign.data && (
        <details className="claim-table" open={!narrow}>
          <summary onClick={(e) => !narrow && e.preventDefault()}>What each tier gets<Icon name="down" size={18} /></summary>
          <ul>
            {campaign.data.tiers.map((t, i) => (
              <li key={t.name} className={i === pass.tier ? 'mine' : ''}>
                <i className="swatch" style={{ background: SKINS[i].swatch }} />
                <span>{t.name}</span>
                <strong>{drop.perTier[i] ? `${tokens(drop.perTier[i], drop.decimals)} ${drop.symbol}` : 'None'}</strong>
              </li>
            ))}
          </ul>
          <p>{drop.claimed} of {drop.eligible} eligible passes have claimed.</p>
        </details>
      )}
    </article>
  );
}

function Send({ pass }: { pass: WalletPass }) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState('');
  const valid = /^g1[0-9a-z]{38}$/.test(to.trim());
  if (!open) return <button type="button" className="quiet-button" onClick={() => setOpen(true)}>Send this pass</button>;
  return (
    <form className="send" onSubmit={(e) => {
      e.preventDefault();
      if (!valid) return;
      propose({
        calls: [{ realm: 'backed', func: 'TransferPass', args: [to.trim(), pass.id] }],
        title: `Send ${pass.tierName} No. ${pass.edition}`,
        lines: [['To', short(to.trim())], ['Campaign', pass.title]],
        note: 'Unclaimed drops move with the pass. A refund, if one ever opens, still goes to whoever paid.',
        action: 'Sign and send the pass',
        done: 'The pass has a new holder',
        onDone: () => setOpen(false),
      });
    }}>
      <input autoFocus placeholder="g1… address" aria-label="Recipient address" value={to} onChange={(e) => setTo(e.target.value)} spellCheck={false} />
      <button type="submit" className="btn btn-ink" disabled={!valid}><span>Send</span></button>
    </form>
  );
}

const STATUS = { held: 'Held until the goal', confirmed: 'Confirmed', refundable: 'Refund open', refunded: 'Refunded' };

function Owned({ pass }: { pass: WalletPass }) {
  const holes = usePunch(holesOf(pass));
  const claimed = pass.rewards.filter((r) => r.state === 'claimed');
  const open = pass.rewards.filter((r) => r.state === 'open');
  return (
    <article className="owned">
      <PassView face={face(pass)} holes={holes} />
      <h3><a href={`#/c/${pass.campaign}`}>{pass.title}</a></h3>
      <p className="quiet">{pass.tierName}, {gnot(pass.amount)} GNOT</p>
      <p className={`status status-${pass.status}`}>{STATUS[pass.status]}</p>
      <p className="quiet">
        {open.length ? `${open.length} ${open.length === 1 ? 'drop' : 'drops'} waiting` : claimed.length ? `Claimed ${claimed.map((r) => `${tokens(r.amount, r.decimals)} ${r.symbol}`).join(', ')}` : pass.status === 'confirmed' && pass.model !== 'charity' ? 'No drop yet' : ' '}
      </p>
      <Send pass={pass} />
    </article>
  );
}

/** Everything this address has put behind other people's work, from the chain. */
function Impact({ data, me }: { data: Wallet; me: string }) {
  const { totals } = data;
  const parts = [
    ['Confirmed pledges', totals.confirmed, 'var(--leaf)'],
    ['Held until a goal', totals.held, 'var(--flame)'],
    ['Waiting for you to take back', totals.refundable, '#8fb4ff'],
    ['Given to causes', totals.given, '#d062c8'],
    ['Taken back', totals.refunded, 'var(--line)'],
  ].filter(([, sum]) => Number(sum) > 0) as [string, number, string][];
  // What still stands behind a campaign: money taken back is shown, not counted.
  const behind = totals.confirmed + totals.held + totals.given;
  const campaigns = new Set([
    ...[...data.passes, ...data.moved].filter((p) => p.backer === me && p.status !== 'refunded' && p.status !== 'refundable').map((p) => p.campaign),
    ...data.gifts.map((g) => g.campaign),
  ]).size;
  const claimed = new Map<string, number>();
  data.passes.forEach((p) => p.rewards.filter((r) => r.state === 'claimed').forEach((r) => {
    claimed.set(r.symbol, (claimed.get(r.symbol) ?? 0) + r.amount / 10 ** r.decimals);
  }));
  const all = parts.reduce((s, [, sum]) => s + sum, 0);
  if (!all) return null;

  return (
    <section className="impact">
      <h2>Your impact</h2>
      <div className="impact-in">
        <div>
          <p className="impact-sum"><CountUp value={behind} format={(n) => gnot(Math.floor(n / 1_000_000) * 1_000_000)} /><span>GNOT</span></p>
          <p>
            behind {campaigns} {campaigns === 1 ? 'campaign' : 'campaigns'}
            {claimed.size > 0 && `, with ${[...claimed].map(([symbol, sum]) => `${gnot(sum * 1_000_000)} ${symbol}`).join(' and ')} claimed along the way`}.
          </p>
        </div>
        <div>
          <div className="impact-bar" aria-hidden="true">
            {parts.map(([name, sum, color]) => <i key={name} style={{ flexGrow: sum, background: color }} />)}
          </div>
          <ul>
            {parts.map(([name, sum, color]) => (
              <li key={name}><i style={{ background: color }} /><span>{name}</span><strong>{gnot(sum)} GNOT</strong></li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function Passes() {
  const wallet = useStore(walletStore);
  const me = wallet.address;
  const read = useRead(me ? `wallet:${me}` : '', () => chain.wallet(me));
  // A claim made on this visit stays in place, punched.
  const [mine, setMine] = useState<string[]>([]);
  const data = read.data;

  const rewards = data?.passes.flatMap((p) => p.rewards.map((r) => ({ pass: p, reward: r, key: `${r.drop}:${p.id}` }))) ?? [];
  const waiting = rewards.filter((x) => x.reward.state === 'open' || (mine.includes(x.key) && x.reward.state === 'claimed'));
  useEffect(() => {
    const open = rewards.filter((x) => x.reward.state === 'open').map((x) => x.key);
    if (open.some((k) => !mine.includes(k))) setMine((m) => [...new Set([...m, ...open])]);
  });
  useEffect(() => setMine([]), [me]);

  if (!me) {
    return (
      <div className="wrap page">
        <Notice title="Connect to see your passes">
          <p>Your passes, refunds and drops are read from the chain by your address.</p>
          <Button kind="ink" big onClick={() => void connect()}>Connect {CONFIG.devSigner ? '' : 'Adena'}</Button>
          {wallet.message && <p className="warn">{wallet.message}</p>}
        </Notice>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="wrap page">
        {read.error ? (
          <Notice title="Your passes could not be read">
            <p>{read.error}</p>
            <Button kind="ink" onClick={read.reload}>Try again</Button>
          </Notice>
        ) : <div className="placeholder" aria-label="Reading the chain" />}
      </div>
    );
  }

  const refunds = [...data.passes, ...data.moved].filter((p) => p.status === 'refundable' && p.backer === me);
  const sent = data.moved;
  const ready = waiting.filter((x) => x.reward.state === 'open').length;
  const owed = refunds.reduce((s, p) => s + p.amount, 0);

  return (
    <div className="wrap page claim-center">
      <header className="page-head">
        <h1>{ready || refunds.length ? 'Something is waiting' : 'Your passes'}</h1>
        <p>
          {data.passes.length
            ? [`You hold ${data.passes.length} ${data.passes.length === 1 ? 'pass' : 'passes'}.`,
              ready ? `${ready} ${ready === 1 ? 'drop is' : 'drops are'} ready to claim.` : '',
              owed ? `${gnot(owed)} GNOT can come back to you.` : ''].filter(Boolean).join(' ')
            : 'Nothing here yet. Back a campaign and its pass appears in this room.'}
        </p>
        {!data.passes.length && <Button kind="money" big href="#/">Explore campaigns</Button>}
      </header>

      {waiting.length > 0 && (
        <section aria-label="Drops">
          <div className="claims">
            {waiting.map((x) => <ClaimCard key={x.key} pass={x.pass} reward={x.reward} />)}
          </div>
        </section>
      )}

      {refunds.length > 0 && (
        <section className="refunds">
          <div className="section-head">
            <h2>Refunds</h2>
            {refunds.length > 1 && <Button kind="line" onClick={() => refund(refunds)}>Take back all, {gnot(owed)} GNOT</Button>}
          </div>
          <ul>
            {refunds.map((p) => (
              <li key={p.id}>
                <PassView face={face(p)} className="refund-pass" tilt={[-0.04, -0.3]} />
                <div>
                  <h3>{p.title} missed its goal</h3>
                  <p className="quiet">{p.tierName} No. {p.edition}. The realm still holds your {gnot(p.amount)} GNOT.</p>
                </div>
                <Button kind="money" onClick={() => refund([p])}>Take back {gnot(p.amount)} GNOT</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Impact data={data} me={me} />

      {data.passes.length > 0 && (
        <section>
          <h2>Every pass you hold</h2>
          <div className="shelf">
            {data.passes.map((p, i) => (
              <Reveal key={p.id} delay={(i % 4) * 60}>
                <Owned pass={p} />
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {(data.gifts.length > 0 || sent.length > 0) && (
        <section className="trail">
          <h2>Also yours</h2>
          <ul className="backers">
            {data.gifts.map((g) => (
              <li key={`g${g.campaign}-${g.at}`}>
                <i className="swatch"><Icon name="heart" size={14} /></i>
                <span className="who"><strong><a href={`#/c/${g.campaign}`}>A gift to {g.title}</a></strong><span className="quiet">{day(g.at)}</span></span>
                <span className="sum"><strong>{gnot(g.amount)} GNOT</strong></span>
              </li>
            ))}
            {sent.map((p) => (
              <li key={`m${p.id}`}>
                <i className="swatch"><Icon name="out" size={14} /></i>
                <span className="who"><strong>{p.tierName} No. {p.edition} of {p.title}</strong><span className="quiet">now held by {short(p.holder)}</span></span>
                <span className="sum"><strong>{gnot(p.amount)} GNOT</strong></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
