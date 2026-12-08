// One campaign: what it asks, what the money does, and the passes themselves.
import { useEffect, useRef, useState } from 'react';
import { canPayOut, closeCampaign, needsClosing, payOut, payable } from '../actions';
import { chain } from '../chain';
import type { Note } from '../chain';
import { CONFIG } from '../config';
import { CATEGORY, MODEL, ago, day, gnot, percent, rule, short, tokens } from '../format';
import { SKINS } from '../pass/paint';
import { PassView } from '../pass/PassView';
import { useRead, useStore } from '../store';
import type { Campaign as Data, Tier } from '../types';
import { Button, Copy, CountUp, Cover, Icon, Notice, Progress, Reveal, StatePill, statusText } from '../ui';
import { propose, walletStore } from '../wallet';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const goTiers = () => document.getElementById('tiers')?.scrollIntoView({ behavior: 'smooth' });

function backTier(c: Data, t: Tier, i: number) {
  const edition = t.minted + 1;
  propose({
    calls: [{ realm: 'backed', func: 'Back', args: [c.id, i], send: t.price }],
    title: `${t.name} pass for ${c.title}`,
    lines: [
      ['Your pass', `No. ${edition}${t.supply ? ` of ${t.supply}` : ''}`],
      ['Model', MODEL[c.model]],
    ],
    note: rule(c),
    action: `Sign and send ${gnot(t.price)} GNOT`,
    done: `${t.name} No. ${edition} is yours`,
    pass: { tier: i, tierName: t.name, title: c.title, edition, amount: t.price, supply: t.supply },
  });
}

function Give({ c }: { c: Data }) {
  const [amount, setAmount] = useState('10');
  const [message, setMessage] = useState('');
  const value = Math.round(Number(amount.replace(',', '.')) * 1_000_000);
  const valid = Number.isFinite(value) && value >= 100_000 && value <= 1_000_000_000_000;
  return (
    <form className="give" onSubmit={(e) => {
      e.preventDefault();
      if (!valid) return;
      propose({
        calls: [{ realm: 'backed', func: 'Donate', args: [c.id, message.trim()], send: value }],
        title: `A gift to ${c.title}`,
        lines: [['To', short(c.recipient)], ...(message.trim() ? [['Message', message.trim()] as [string, string]] : [])],
        note: rule(c),
        action: `Sign and give ${gnot(value)} GNOT`,
        done: 'Thank you. Your gift arrived',
      });
    }}>
      <div className="give-row">
        <label>
          <span>Amount, GNOT</span>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!valid} />
        </label>
        <label className="give-message">
          <span>Message, optional</span>
          <input value={message} maxLength={140} onChange={(e) => setMessage(e.target.value)} />
        </label>
      </div>
      <div className="give-picks">
        {['5', '25', '100'].map((v) => (
          <button key={v} type="button" className="chip" aria-pressed={amount === v} onClick={() => setAmount(v)}>{v} GNOT</button>
        ))}
        <button type="submit" className="btn btn-money" disabled={!valid}><span>Give</span></button>
      </div>
      {!valid && <p className="warn">Give between 0.1 and 1,000,000 GNOT.</p>}
    </form>
  );
}

function Panel({ c }: { c: Data }) {
  const wallet = useStore(walletStore);
  const me = wallet.address;
  const live = c.state === 'live';
  const waiting = needsClosing(c);
  const canWithdraw = canPayOut(c, me);
  const owed = c.state === 'failed' && c.passList.filter((p) => p.backer === me && p.status === 'refundable').reduce((s, p) => s + p.amount, 0);
  const unused = c.match ? c.match.budget - c.match.used - c.match.returned : 0;

  return (
    <div className="panel">
      <h1>{c.title}</h1>
      <p className="lead">{c.summary}</p>
      <div className="tags">
        {!live && <StatePill campaign={c} />}
        <span className="pill">{CATEGORY[c.category]}</span>
        {c.model !== 'charity' && <span className="pill">{MODEL[c.model]}</span>}
      </div>

      <p className="raised">
        <strong><CountUp value={c.raised + c.matched} format={(n) => gnot(Math.floor(n / 1_000_000) * 1_000_000 === n ? n : Math.floor(n / 10_000) * 10_000)} /></strong>
        <span>GNOT of {gnot(c.goal)}, {percent(c)}%</span>
      </p>
      <Progress raised={c.raised} matched={c.matched} goal={c.goal} />
      <p className="meta">
        {plural(c.backers, 'backer')}, {plural(c.passes, 'pass', 'passes')}{live ? `, ${statusText(c)}` : `, closed ${day(c.deadline)}`}
      </p>
      {c.match && (
        <p className="match">
          <i aria-hidden="true" />
          <span>
            <strong>{c.match.name}</strong>{' '}
            {unused > 0 && live ? `adds one GNOT for each of yours, ${gnot(unused)} GNOT left to match.` : `matched ${gnot(c.match.used)} GNOT, shown striped.`}
          </span>
        </p>
      )}
      <p className="rule">{rule(c)}</p>

      {live && c.model !== 'goal' && <Give c={c} />}
      {live && <Button kind={c.model === 'goal' ? 'money' : 'line'} big wide onClick={goTiers}>{c.model === 'charity' ? 'Or take a thank-you pass' : 'Choose a pass'}</Button>}
      {waiting && <Button kind="ink" big wide onClick={() => closeCampaign(c)}>Close the campaign</Button>}
      {canWithdraw && <Button kind="money" big wide onClick={() => payOut(c)}>Pay out {gnot(payable(c))} GNOT</Button>}
      {!!owed && <Button kind="money" big wide href="#/passes">Take back {gnot(owed)} GNOT</Button>}
    </div>
  );
}

/** The link to this campaign: the phone's share sheet, or the clipboard. */
function Share({ c }: { c: Data }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ title: `${c.title} on Backed`, text: c.summary, url: location.href }).catch(() => {});
      return;
    }
    await navigator.clipboard?.writeText(location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  return (
    <button type="button" className="share" onClick={() => void share()}>
      <Icon name={copied ? 'check' : 'share'} size={17} />
      {copied ? 'Link copied' : 'Share'}
    </button>
  );
}

/** Keeps the way to back at hand once the top of the page has scrolled away. */
function ActionBar({ c }: { c: Data }) {
  const [show, setShow] = useState(false);
  const gift = c.model === 'charity';

  useEffect(() => {
    // Shown once the passes have been read and left behind.
    let frame = 0;
    const check = () => {
      frame = 0;
      const passes = document.getElementById('tiers');
      setShow(!!passes && passes.getBoundingClientRect().bottom < innerHeight * 0.4);
    };
    const later = () => { frame ||= requestAnimationFrame(check); };
    addEventListener('scroll', later, { passive: true });
    addEventListener('resize', later);
    check();
    return () => {
      removeEventListener('scroll', later);
      removeEventListener('resize', later);
      cancelAnimationFrame(frame);
    };
  }, []);

  const act = () => {
    if (!gift) return goTiers();
    const amount = document.querySelector<HTMLInputElement>('.give input');
    amount?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    amount?.focus({ preventScroll: true });
  };

  return (
    <div className={`action-bar${show ? ' on' : ''}`}>
      <Cover art={c.art} />
      <div className="action-words">
        <strong>{c.title}</strong>
        <span>{gnot(c.raised + c.matched)}<em className="of"> of {gnot(c.goal)}</em> GNOT, {statusText(c)}</span>
        <Progress raised={c.raised} matched={c.matched} goal={c.goal} />
      </div>
      <Button kind="money" onClick={act}>{gift ? 'Give' : 'Choose a pass'}</Button>
    </div>
  );
}

function Tiers({ c }: { c: Data }) {
  const wallet = useStore(walletStore);
  const row = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const closed = c.state !== 'live';

  return (
    <section className="tiers-section" id="tiers">
      <div className="wrap">
        <h2>{closed ? 'The passes' : c.model === 'charity' ? 'Thank-you passes' : 'Pick your pass'}</h2>
        <p className="hint">Drag a pass to turn it. Tap it to read the back.</p>
        <div className={`tiers tiers-${c.tiers.length}`} ref={row}
          onScroll={() => {
            const el = row.current!;
            const step = (el.firstElementChild as HTMLElement).offsetWidth + 14;
            setAt(Math.round(el.scrollLeft / step));
          }}>
          {c.tiers.map((t, i) => {
            const left = t.supply ? t.supply - t.minted : Infinity;
            const mine = c.passList.filter((p) => p.tier === i && p.holder === wallet.address);
            return (
              <Reveal key={t.name} delay={i * 80} className="tier">
                <div className="tier-pass" style={{ ['--glow' as string]: ['#f1dfb8', '#7fb0ff', '#d5dae4', '#d062c8'][i] }}>
                <PassView face={{
                  tier: i,
                  tierName: t.name,
                  title: c.title,
                  edition: mine.length ? `No. ${mine[0].edition}${t.supply ? ` of ${t.supply}` : ''}` : left ? `No. ${t.minted + 1}${t.supply ? ` of ${t.supply}` : ''}` : 'Sold out',
                  amount: `${gnot(t.price)} GNOT`,
                  foot: mine.length ? `Yours · pass ${mine[0].id}` : closed ? 'Closed' : 'Not minted yet',
                  perks: t.perks,
                }} />
                </div>
                <h3>{t.name}</h3>
                <p className="price">{gnot(t.price)} <span>GNOT</span></p>
                <p className="perks">{t.perks}</p>
                <p className="left">
                  {t.supply ? (left ? `${left} of ${t.supply} left` : 'Sold out') : `${t.minted} minted, no limit`}
                  {mine.length > 0 && <span className="yours"><Icon name="check" size={14} />you hold {mine.length}</span>}
                </p>
                {!closed && (
                  <Button kind="money" wide disabled={!left} onClick={() => backTier(c, t, i)}>
                    {left ? `Back ${gnot(t.price)} GNOT` : 'Sold out'}
                  </Button>
                )}
              </Reveal>
            );
          })}
        </div>
        <div className="dots" aria-hidden="true">
          {c.tiers.map((t, i) => <i key={t.name} className={i === at ? 'on' : ''} />)}
        </div>
      </div>
    </section>
  );
}

const TABS = ['Story', 'Updates', 'Rewards', 'Backers', 'Proof'] as const;

function Rewards({ c }: { c: Data }) {
  if (c.model === 'charity') return <p className="empty">Charity campaigns carry no token rewards. A pass here is a thank-you and nothing else.</p>;
  if (!c.dropList.length) return <p className="empty">No reward drop yet. The creator can open one once the goal is met; only passes that exist at that moment take part.</p>;
  return (
    <div className="drops">
      {c.dropList.map((d) => (
        <article key={d.id} className="drop">
          <h3>{d.title}</h3>
          <p className="drop-pool"><strong>{tokens(d.pool, d.decimals)}</strong> {d.symbol}, funded in full before the first claim</p>
          <ul>
            {c.tiers.map((t, i) => (
              <li key={t.name}>
                <i className="swatch" style={{ background: SKINS[i].swatch }} />
                <span>{t.name}</span>
                <strong>{d.perTier[i] ? `${tokens(d.perTier[i], d.decimals)} ${d.symbol}` : 'Not included'}</strong>
              </li>
            ))}
          </ul>
          <p className="quiet">{d.claimed} of {d.eligible} eligible passes have claimed. {d.open ? `Open until ${day(d.deadline)}; whoever holds the pass claims, once.` : 'Closed.'}</p>
          {d.open && <Button kind="line" href="#/passes">Claim with your pass</Button>}
        </article>
      ))}
    </div>
  );
}

/** A perk opened by a second realm: it only asks whether the caller holds a pass. */
function Backstage({ c }: { c: Data }) {
  const me = useStore(walletStore).address;
  const [line, setLine] = useState('');
  const wall = useRead('wall', () => chain.wall());
  const may = useRead(me ? `can:${c.id}:${me}` : '', () => chain.canSign(me, c.id));
  const notes: Note[] = wall.data?.filter((n) => n.campaign === c.id) ?? [];
  const signed = notes.some((n) => n.by === me);
  const text = line.trim();
  const plain = !/[[\]()<>`|*_#!\\]/.test(text);
  const least = c.tiers[2];
  // Only a campaign with a third tier has anyone to let in.
  if (!least) return null;

  return (
    <section className="backstage">
      <header>
        <h3>Backstage</h3>
        <p>A separate contract keeps this wall. It asks the chain one thing, whether you hold a {least.name} pass or higher, and needs no permission from Backed.</p>
      </header>
      {notes.length > 0 && (
        <ul>
          {notes.map((n) => (
            <li key={n.by}>
              <p>{n.line}</p>
              <span className="mono">{n.by === me ? 'you' : short(n.by)}</span>
            </li>
          ))}
        </ul>
      )}
      {may.data && !signed ? (
        <form onSubmit={(e) => {
          e.preventDefault();
          if (!text || !plain) return;
          propose({
            calls: [{ realm: 'backstage', func: 'Sign', args: [c.id, text] }],
            title: `Sign the ${c.title} wall`,
            lines: [['Your line', text], ['Opened by', `${least.name} pass or higher`]],
            note: 'One line per address. It is public and stays on chain.',
            action: 'Sign the wall',
            done: 'Your line is on the wall',
            onDone: () => setLine(''),
          });
        }}>
          <input value={line} maxLength={80} placeholder="One line for the others" aria-label="Your line for the wall" onChange={(e) => setLine(e.target.value)} />
          <button type="submit" className="btn btn-money" disabled={!text || !plain}><span>Sign the wall</span></button>
          {!plain && <p className="warn">Plain words only: no brackets or markdown signs.</p>}
        </form>
      ) : (
        <p className="backstage-state">
          {signed ? <><Icon name="check" size={16} />Your line is on the wall</> : `Closed to you: a confirmed ${least.name} pass opens it.`}
        </p>
      )}
    </section>
  );
}

function Backers({ c }: { c: Data }) {
  const rows = [
    ...c.passList.map((p) => ({
      key: `p${p.id}`, at: p.at, who: p.holder, amount: p.amount, tier: p.tier,
      what: `${c.tiers[p.tier].name} No. ${p.edition}${p.status === 'refunded' ? ', refunded' : p.holder !== p.backer ? ', passed on' : ''}`,
    })),
    ...c.gifts.map((g, i) => ({ key: `g${i}`, at: g.at, who: g.backer, amount: g.amount, tier: -1, what: g.message || 'A gift' })),
  ].sort((a, b) => b.at - a.at);
  if (!rows.length) return <p className="empty">Nobody yet. The first pass of every tier is still to be taken.</p>;
  return (
    <ul className="backers">
      {rows.map((r) => (
        <li key={r.key}>
          <i className="swatch" style={r.tier >= 0 ? { background: SKINS[r.tier].swatch } : undefined}>{r.tier < 0 && <Icon name="heart" size={14} />}</i>
          <span className="who">
            <strong>{r.what}</strong>
            <span className="quiet mono">{short(r.who)}</span>
          </span>
          <span className="sum">
            <strong>{gnot(r.amount)} GNOT</strong>
            <span className="quiet">{ago(r.at)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Proof({ c }: { c: Data }) {
  const first = c.passList[0]?.id;
  const art = useRead(first ? `svg:${first}` : '', () => chain.passSvg(first!));
  return (
    <div className="proof">
      <dl className="facts">
        <div><dt>Realm</dt><dd><Copy value={CONFIG.realm} /></dd></div>
        <div><dt>Campaign number</dt><dd>{c.id}</dd></div>
        <div><dt>Created by</dt><dd><Copy value={c.creator} label={short(c.creator)} /></dd></div>
        <div><dt>Money goes to</dt><dd><Copy value={c.recipient} label={short(c.recipient)} /></dd></div>
        <div><dt>Deadline</dt><dd>{day(c.deadline)}, {new Date(c.deadline * 1000).toISOString().slice(11, 16)} UTC</dd></div>
        <div><dt>This creator so far</dt><dd>{plural(c.record.campaigns, 'campaign')}, {c.record.funded} funded, {c.record.failed} missed</dd></div>
        {CONFIG.gnoweb && (
          <div><dt>Read it on chain</dt><dd><a href={`${CONFIG.gnoweb}/${CONFIG.realm.replace('gno.land/', '')}:campaign/${c.id}`} target="_blank" rel="noreferrer">Open in GnoWeb</a></dd></div>
        )}
      </dl>
      {art.data && (
        <figure>
          <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(art.data)}`} alt={`Pass ${first} as drawn by the realm`} />
          <figcaption>Pass {first}, drawn by the realm itself. No server holds this picture.</figcaption>
        </figure>
      )}
    </div>
  );
}

/** The last passes minted here, stacked like tickets on a counter. */
function Latest({ c, onAll }: { c: Data; onAll: () => void }) {
  const last = [...c.passList].sort((a, b) => b.at - a.at || b.id - a.id).slice(0, 4);
  if (!last.length) return null;
  return (
    <aside className="latest">
      <h3>Latest passes</h3>
      <ul>
        {last.map((p) => (
          <li key={p.id} style={{ background: SKINS[p.tier].swatch, color: SKINS[p.tier].ink }}>
            <span>
              <strong>{c.tiers[p.tier].name} No. {p.edition}</strong>
              <span className="mono">{short(p.holder)}, {ago(p.at)}</span>
            </span>
            <strong>{gnot(p.amount)} GNOT</strong>
          </li>
        ))}
      </ul>
      <button type="button" className="quiet-button" onClick={onAll}>All {plural(c.passes, 'pass', 'passes')}</button>
    </aside>
  );
}

export function Campaign({ id }: { id: number }) {
  const read = useRead(`campaign:${id}`, () => chain.campaign(id));
  const [tab, setTab] = useState<(typeof TABS)[number]>('Story');
  const line = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const c = read.data;

  useEffect(() => {
    document.title = c ? `${c.title} — Backed` : 'Backed';
    return () => void (document.title = 'Backed — back it early, keep the pass');
  }, [c]);

  useEffect(() => {
    const on = bar.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (on && line.current) line.current.style.cssText = `width:${on.offsetWidth}px;transform:translateX(${on.offsetLeft}px)`;
  }, [tab, c]);

  if (!c) {
    return (
      <div className="wrap page">
        {read.error ? (
          <Notice title="This campaign could not be read">
            <p>{read.error}</p>
            <Button kind="ink" href="#/">All campaigns</Button>
          </Notice>
        ) : <div className="placeholder" aria-label="Reading the chain" />}
      </div>
    );
  }

  return (
    <>
      <div className="wrap page">
        <div className="page-bar">
          <a className="back" href={c.model === 'charity' ? '#/charity' : '#/'}><Icon name="arrow" size={16} />{c.model === 'charity' ? 'All causes' : 'All campaigns'}</a>
          <Share c={c} />
        </div>
        <div className="head">
          <div className="head-picture">
            <Cover art={c.art} shared />
          </div>
          <Panel c={c} />
        </div>
      </div>

      <Tiers c={c} />

      <div className="wrap more">
        <div className="tabbar" role="tablist" ref={bar}>
          {TABS.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>
          ))}
          <span ref={line} aria-hidden="true" />
        </div>
        <div className="more-in">
        <div className="tab-body" role="tabpanel" key={tab}>
          {tab === 'Story' && (
            <div className="prose">
              {c.story.split('\n\n').map((p, i) => <p key={i}>{p}</p>)}
              <p className="links">
                {c.website && <a href={c.website} target="_blank" rel="noreferrer nofollow">Website<Icon name="out" size={16} /></a>}
                {c.roadmap && <a href={c.roadmap} target="_blank" rel="noreferrer nofollow">Roadmap<Icon name="out" size={16} /></a>}
              </p>
            </div>
          )}
          {tab === 'Updates' && (
            c.updates.length ? (
              <div className="prose">
                {[...c.updates].reverse().map((u) => (
                  <article key={u.height + u.title}>
                    <h3>{u.title}</h3>
                    <p className="quiet">{ago(u.at)}, block {u.height}</p>
                    <p>{u.body}</p>
                  </article>
                ))}
              </div>
            ) : <p className="empty">No updates yet.</p>
          )}
          {tab === 'Rewards' && <><Rewards c={c} /><Backstage c={c} /></>}
          {tab === 'Backers' && <Backers c={c} />}
          {tab === 'Proof' && <Proof c={c} />}
        </div>
        {(tab === 'Story' || tab === 'Updates') && <Latest c={c} onAll={() => setTab('Backers')} />}
        </div>
      </div>
      {c.state === 'live' && <ActionBar c={c} />}
    </>
  );
}
