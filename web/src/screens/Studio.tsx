// The creator's room: what each campaign has really received, and everything
// that can be done with it now.
import { useState } from 'react';
import { canPayOut, closeCampaign, needsClosing, payOut, payable } from '../actions';
import { chain } from '../chain';
import { CONFIG, sibling } from '../config';
import { day, gnot, percent, tokens } from '../format';
import { SKINS } from '../pass/paint';
import { useRead, useStore } from '../store';
import type { Campaign, Summary } from '../types';
import { Button, CountUp, Cover, Dropdown, Notice, Progress, StatePill } from '../ui';
import { connect, propose, walletStore } from '../wallet';

const TIDE = 100; // base units in one TIDE

/** What the campaign has received, tier by tier. */
function Ledger({ c, me }: { c: Campaign; me: string }) {
  const top = Math.max(1, ...c.tiers.map((t) => t.raised));
  return (
    <section className="ledger" aria-label="Received">
      <div className="ledger-total">
        <p className="ledger-sum">
          <CountUp value={c.raised + c.matched} format={(n) => gnot(Math.floor(n / 1_000_000) * 1_000_000)} />
          <span>GNOT of {gnot(c.goal)}, {percent(c)}%</span>
        </p>
        <Progress raised={c.raised} matched={c.matched} goal={c.goal} />
        <dl className="ledger-facts">
          <div><dt>Backers</dt><dd>{c.backers}</dd></div>
          <div><dt>Passes</dt><dd>{c.passes}</dd></div>
          <div><dt>{c.model === 'goal' ? 'Paid out' : 'Received by you'}</dt><dd>{gnot(c.model === 'goal' ? c.withdrawn : c.raised + c.matched)} GNOT</dd></div>
        </dl>
        {needsClosing(c) && <Button kind="money" big wide onClick={() => closeCampaign(c)}>Close the campaign</Button>}
        {canPayOut(c, me) && <Button kind="money" big wide onClick={() => payOut(c)}>Pay out {gnot(payable(c))} GNOT</Button>}
        {c.model === 'goal' && c.state === 'live' && <p className="quiet">The realm holds this until {day(c.deadline)}. It is yours if the goal is met.</p>}
      </div>
      <ul className="ledger-tiers">
        {c.tiers.map((t, i) => (
          <li key={t.name}>
            <i className="swatch" style={{ background: SKINS[i].swatch }} />
            <span className="ledger-name"><strong>{t.name}</strong><span>{gnot(t.price)} GNOT</span></span>
            <span className="ledger-bar"><i style={{ width: `${(t.raised / top) * 100}%`, background: SKINS[i].swatch }} /></span>
            <span className="ledger-count"><strong>{gnot(t.raised)} GNOT</strong><span>{t.supply ? `${t.minted} of ${t.supply}` : `${t.minted} minted`}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PostUpdate({ c }: { c: Campaign }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const ready = title.trim() && body.trim();
  return (
    <form className="tool" onSubmit={(e) => {
      e.preventDefault();
      if (!ready) return;
      propose({
        calls: [{ realm: 'backed', func: 'PostUpdate', args: [c.id, title.trim(), body.trim()] }],
        title: `Publish an update on ${c.title}`,
        lines: [['Headline', title.trim()]],
        note: 'Updates are public and permanent.',
        action: 'Sign and publish',
        done: 'The update is on the campaign page',
        onDone: () => (setTitle(''), setBody('')),
        next: () => ({ label: 'Open the campaign', href: `#/c/${c.id}` }),
      });
    }}>
      <h2>{c.model === 'charity' ? 'Report' : 'Update'}</h2>
      <p className="quiet">{c.model === 'charity' ? 'Say what the money did. Donors read it on the campaign page.' : 'Tell backers what moved. It appears on the campaign page.'}</p>
      <label className="field">
        <span className="field-label"><span>Headline</span></span>
        <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="field">
        <span className="field-label"><span>What happened</span><span className="field-hint">{body.length} of 800</span></span>
        <textarea rows={4} maxLength={800} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <button type="submit" className="btn btn-ink btn-wide" disabled={!ready}><span>Publish update</span></button>
      {!ready ? <p className="fine" aria-live="polite">{!title.trim() && !body.trim() ? 'Add a headline and what happened.' : !title.trim() ? 'Add a headline.' : 'Say what happened.'}</p>
        : <p className="fine">Backers read it on the campaign page. It cannot be edited afterwards.</p>}
      {c.updates.length > 0 && <p className="fine">Last one: “{c.updates[0].title}”, {day(c.updates[0].at)}.</p>}
    </form>
  );
}

const WINDOWS: [string, string][] = [['600', '10 minutes (test)'], ['604800', '7 days'], ['2592000', '30 days'], ['7776000', '90 days']];

function OpenDrop({ c, me }: { c: Campaign; me: string }) {
  const stats = useRead('stats', chain.stats);
  const wallet = useRead(`tide:${me}`, () => chain.tide(me));
  const [title, setTitle] = useState('');
  const [per, setPer] = useState<string[]>(() => c.tiers.map((_, i) => String([100, 300, 1200, 4000][i])));
  const [span, setSpan] = useState('2592000');

  const closedReason = c.model === 'charity' ? 'Charity campaigns carry no token rewards.'
    : c.model === 'goal' && c.state !== 'funded' ? 'A drop opens once the goal is met. Only passes that exist at that moment take part.'
      : c.passes === 0 ? 'A drop needs at least one issued pass.' : '';
  if (closedReason) {
    return (
      <div className="tool tool-closed">
        <h2>Reward drop</h2>
        <p className="quiet">{closedReason}</p>
      </div>
    );
  }

  const amounts = per.map((v) => (/^\d+(\.\d{1,2})?$/.test(v.trim() || '0') ? Math.round(Number(v || 0) * TIDE) : NaN));
  const pool = amounts.reduce((sum, a, i) => sum + a * c.tiers[i].minted, 0);
  const eligible = amounts.reduce((sum, a, i) => sum + (a > 0 ? c.tiers[i].minted : 0), 0);
  const balance = wallet.data?.balance ?? 0;
  const short = Number.isFinite(pool) && pool > balance;
  // What still stands between the form and the button, in words.
  const why = !title.trim() ? 'Name the drop to open it.'
    : !Number.isFinite(pool) ? 'Amounts are numbers with up to two decimals.'
      : pool === 0 ? 'Give at least one tier an amount.'
        : short ? 'The pool is larger than your TIDE.' : '';
  const ready = !why && !!stats.data;

  return (
    <form className="tool" onSubmit={(e) => {
      e.preventDefault();
      if (!ready) return;
      propose({
        calls: [
          { realm: 'tidetoken', func: 'Approve', args: [stats.data!.realm, pool] },
          { realm: 'backed', func: 'OpenDrop', args: [c.id, title.trim(), `${sibling('tidetoken')}.TIDE`, amounts.join(','), Number(span)] },
        ],
        title: `Open “${title.trim()}”`,
        lines: [
          ['Pool', `${tokens(pool, 2)} TIDE, moved to the realm now`],
          ['Eligible', `${eligible} ${eligible === 1 ? 'pass' : 'passes'} that exist today`],
          ['Claim window', WINDOWS.find(([v]) => v === span)![1]],
        ],
        note: 'The whole pool is funded before anyone can claim. What is not claimed returns to you after the window.',
        action: 'Sign and fund the drop',
        done: 'The drop is open',
        next: () => ({ label: 'See it on the campaign', href: `#/c/${c.id}` }),
        onDone: () => setTitle(''),
      });
    }}>
      <h2>Reward drop</h2>
      <p className="quiet">Send your test token to every pass that exists today. Each pass claims once.</p>
      <label className="field">
        <span className="field-label"><span>Name of the drop</span></span>
        <input value={title} maxLength={60} placeholder="Network launch" onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="field">
        <span className="field-label"><span>TIDE for each pass</span><span className="field-hint">0 leaves a tier out</span></span>
        <ul className="drop-rows">
          {c.tiers.map((t, i) => (
            <li key={t.name}>
              <i className="swatch" style={{ background: SKINS[i].swatch }} />
              <span>{t.name}<em>{t.minted} {t.minted === 1 ? 'pass' : 'passes'}</em></span>
              <input inputMode="decimal" aria-label={`TIDE per ${t.name} pass`} value={per[i]} onChange={(e) => setPer(per.map((v, n) => (n === i ? e.target.value.replace(',', '.') : v)))} />
            </li>
          ))}
        </ul>
      </div>
      <div className="field">
        <span className="field-label"><span>Claim window</span></span>
        <Dropdown label="Open for" value={span} options={WINDOWS} onChange={setSpan} />
      </div>
      <p className="drop-total">
        <strong>{Number.isFinite(pool) ? tokens(pool, 2) : '—'} TIDE</strong>
        <span>pool, you hold {tokens(balance, 2)}</span>
      </p>
      {short && wallet.data && !wallet.data.drawn && (
        <Button kind="line" wide onClick={() => propose({
          calls: [{ realm: 'tidetoken', func: 'Faucet', args: [] }],
          title: 'Get test TIDE',
          lines: [['You receive', '50,000 TIDE']],
          note: 'TIDE is a test token made for this demo. It has no value, and the faucet works once per address.',
          action: 'Sign and receive',
          done: '50,000 test TIDE are yours',
        })}>Get 50,000 test TIDE</Button>
      )}
      <button type="submit" className="btn btn-money btn-big btn-wide" disabled={!ready}><span>Fund and open the drop</span></button>
      <p className="fine" aria-live="polite">{why || 'Two calls, signed together: approve the pool, then open.'}</p>
    </form>
  );
}

function Drops({ c }: { c: Campaign }) {
  if (!c.dropList.length) return null;
  return (
    <section className="studio-drops">
      <h2>Drops you opened</h2>
      <ul>
        {c.dropList.map((d) => {
          const left = d.pool - d.paid - d.returned;
          return (
            <li key={d.id}>
              <span className="studio-drop-name"><strong>{d.title}</strong><span>{d.open ? `Open until ${day(d.deadline)}` : 'Closed'}</span></span>
              <span><strong>{d.claimed} of {d.eligible}</strong><span>passes claimed</span></span>
              <span><strong>{tokens(d.paid, d.decimals)} of {tokens(d.pool, d.decimals)}</strong><span>{d.symbol} paid</span></span>
              {!d.open && left > 0 && (
                <Button kind="line" onClick={() => propose({
                  calls: [{ realm: 'backed', func: 'ReclaimDrop', args: [d.id] }],
                  title: `Take back what nobody claimed`,
                  lines: [['Amount', `${tokens(left, d.decimals)} ${d.symbol}`]],
                  note: 'The claim window is over. The rest of the pool returns to you.',
                  action: 'Sign and take it back',
                  done: 'The rest of the pool is back',
                })}>Return {tokens(left, d.decimals)} {d.symbol}</Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Desk({ id, me }: { id: number; me: string }) {
  const read = useRead(`campaign:${id}`, () => chain.campaign(id));
  const c = read.data;
  if (!c) return read.error ? <p className="warn">{read.error}</p> : <div className="placeholder" aria-label="Reading the chain" />;
  return (
    <>
      <Ledger c={c} me={me} />
      <div className="tools">
        <OpenDrop key={c.id} c={c} me={me} />
        <PostUpdate key={`u${c.id}`} c={c} />
      </div>
      <Drops c={c} />
    </>
  );
}

function Pick({ items, at, onPick }: { items: Summary[]; at: number; onPick: (id: number) => void }) {
  return (
    <div className="picks" role="tablist" aria-label="Your campaigns">
      {items.map((c) => (
        <button key={c.id} type="button" role="tab" aria-selected={c.id === at} onClick={() => onPick(c.id)}>
          <Cover art={c.art} />
          <span><strong>{c.title}</strong><StatePill campaign={c} /></span>
        </button>
      ))}
    </div>
  );
}

export function Studio() {
  const wallet = useStore(walletStore);
  const me = wallet.address;
  const read = useRead(me ? `wallet:${me}` : '', () => chain.wallet(me));
  const [chosen, setChosen] = useState(0);
  const created = read.data?.created ?? [];
  const at = created.some((c) => c.id === chosen) ? chosen : created[0]?.id ?? 0;

  return (
    <div className="wrap page studio">
      <header className="page-head studio-head">
        <div>
          <h1>Studio</h1>
          <p>Your campaigns as the chain records them: what came in, who holds a pass, and what you can do next.</p>
        </div>
        <Button kind="money" big href="#/create">Start a campaign</Button>
      </header>

      {!me ? (
        <Notice title="Connect to see your campaigns">
          <p>The studio is read from the chain by your address.</p>
          <Button kind="ink" big onClick={() => void connect()}>Connect {CONFIG.devSigner ? '' : 'Adena'}</Button>
          {wallet.message && <p className="warn">{wallet.message}</p>}
        </Notice>
      ) : !read.data ? (
        read.error ? <p className="warn">{read.error}</p> : <div className="placeholder" aria-label="Reading the chain" />
      ) : !created.length ? (
        <Notice title="Nothing published from this account">
          <p>Start a campaign and it is managed from here.{CONFIG.devSigner && ' On this local chain the maker, studio and press test accounts already run some.'}</p>
          <Button kind="ink" big href="#/create">Start a campaign</Button>
        </Notice>
      ) : (
        <>
          <Pick items={created} at={at} onPick={setChosen} />
          <Desk key={at} id={at} me={me} />
        </>
      )}
    </div>
  );
}
