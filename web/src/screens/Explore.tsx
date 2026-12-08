// The front page: a hand of real passes, what was just backed, every campaign.
import { useMemo, useState } from 'react';
import { chain } from '../chain';
import { CATEGORY, ago, gnot, gnotShort, percent, short, timeLeft } from '../format';
import { SKINS, type Face } from '../pass/paint';
import { PassStream, type StreamItem } from '../pass/PassStream';
import { PassView } from '../pass/PassView';
import { supported } from '../pass/stage';
import { useRead } from '../store';
import type { Recent, Summary } from '../types';
import { Button, Cover, Dropdown, Icon, Notice, Progress, Reveal, Rise, StatePill } from '../ui';
import { Money, Story } from './Story';

type Sort = 'featured' | 'new' | 'raised' | 'ending';
type Status = 'all' | 'live' | 'funded' | 'closed';

// The list is returned to as it was left.
const kept = { category: 'all', query: '', sort: 'featured' as Sort, status: 'all' as Status, opened: 0 };

const total = (c: Summary) => c.raised + c.matched;

function featured(items: Summary[], charity: boolean): Summary | undefined {
  const pool = items.filter((c) => (c.model === 'charity') === charity);
  return [...pool].sort((a, b) => Number(b.state === 'live') - Number(a.state === 'live') || b.tiers.length - a.tiers.length || b.passes - a.passes)[0];
}

const faces = (c: Summary): Face[] =>
  c.tiers.map((t, i) => ({
    tier: i,
    tierName: t.name,
    title: c.title,
    edition: t.supply ? `No. ${Math.min(t.minted + 1, t.supply)} of ${t.supply}` : `No. ${t.minted + 1}`,
    amount: `${gnot(t.price)} GNOT`,
    foot: c.state === 'live' ? 'Next pass of this tier' : 'Tier of a closed campaign',
    perks: t.perks,
  }));

const goDown = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

/** The newest passes on chain, and open tiers when there are too few of them. */
function stream(items: Summary[], recent: Recent[], charity: boolean): StreamItem[] {
  const byId = new Map(items.map((c) => [c.id, c]));
  const minted: StreamItem[] = recent
    .filter((r) => byId.has(r.campaign) && (byId.get(r.campaign)!.model === 'charity') === charity)
    .slice(0, 12)
    .map((r) => {
      const supply = byId.get(r.campaign)!.tiers[r.tier].supply;
      return {
        face: {
          tier: r.tier, tierName: r.tierName, title: r.title,
          edition: `No. ${r.edition}${supply ? ` of ${supply}` : ''}`,
          amount: `${gnot(r.amount)} GNOT`, foot: `Pass ${r.id}`,
        },
        href: `#/c/${r.campaign}`,
        line: `${r.tierName} No. ${r.edition} of ${r.title}, backed by ${short(r.backer)} ${ago(r.at)}`,
      };
    });
  if (minted.length >= 6) return minted;
  const open = items
    .filter((c) => (c.model === 'charity') === charity)
    .flatMap((c) => faces(c).map((face) => ({ face, href: `#/c/${c.id}`, line: `${face.tierName} of ${c.title}, ${face.amount}` })));
  return [...minted, ...open].slice(0, 12);
}

function Hero({ passes, charity }: { passes: StreamItem[]; charity: boolean }) {
  return (
    <section className="hero">
      <div className="wrap hero-words">
        <h1>
          <Rise>{charity ? 'Give any sum.' : 'Back it early.'}</Rise>
          <Rise delay={90}>{charity ? 'Keep the proof.' : 'Keep the pass.'}</Rise>
        </h1>
        <p>
          {charity
            ? 'Gifts go straight to the cause. A thank-you pass says you were there.'
            : 'Send GNOT, get a numbered pass. Missed goals are refunded.'}
        </p>
        <div className="hero-actions">
          <Button kind="money" big onClick={() => goDown('campaigns')}>{charity ? 'Choose a cause' : 'Explore campaigns'}</Button>
          <Button kind="line" big onClick={() => goDown('rules')}>How it works</Button>
        </div>
      </div>
      {passes.length > 0 && (supported() ? <PassStream items={passes} /> : (
        <div className="hero-flat wrap">{passes.slice(0, 4).map((p) => <PassView key={p.line} face={p.face} />)}</div>
      ))}
    </section>
  );
}

function CampaignCard({ c, lead }: { c: Summary; lead: boolean }) {
  return (
    <a className={`card${lead ? ' card-lead' : ''}`} href={`#/c/${c.id}`}
      onClick={(e) => {
        // This picture travels into the campaign page.
        kept.opened = c.id;
        document.querySelectorAll<HTMLElement>('.cover').forEach((el) => (el.style.viewTransitionName = ''));
        const cover = e.currentTarget.querySelector<HTMLElement>('.cover');
        if (cover) cover.style.viewTransitionName = 'cover';
      }}>
      <div className="card-picture">
        <Cover art={c.art} shared={kept.opened === c.id} />
        <StatePill campaign={c} />
        {c.tiers.length > 0 && (
          <p className="card-from">
            <span aria-hidden="true">{c.tiers.map((t, i) => <i key={t.name} style={{ background: SKINS[i].swatch }} />)}</span>
            from {gnot(Math.min(...c.tiers.map((t) => t.price)))} GNOT
          </p>
        )}
      </div>
      <div className="card-body">
        <h3>{c.title}</h3>
        <p>{c.summary}</p>
        <Progress raised={c.raised} matched={c.matched} goal={c.goal} />
        <div className="card-line">
          <span><strong>{gnotShort(total(c))} GNOT</strong> {percent(c)}% of goal</span>
          <span className="quiet">{c.state === 'live' ? timeLeft(c.deadline) : `${c.passes} ${c.passes === 1 ? 'pass' : 'passes'}`}</span>
        </div>
      </div>
    </a>
  );
}

export function Explore({ charity = false }: { charity?: boolean }) {
  const list = useRead('list', chain.list);
  const [category, setCategory] = useState(kept.category);
  const [query, setQuery] = useState(kept.query);
  const [sort, setSort] = useState<Sort>(kept.sort);
  const [status, setStatus] = useState<Status>(kept.status);
  Object.assign(kept, { category, query, sort, status });

  const recent = useRead('recent', chain.recent);
  const items = list.data?.items ?? [];
  const passes = useMemo(() => stream(items, recent.data?.items ?? [], charity), [items, recent.data, charity]);
  const star = featured(items, charity);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const found = items.filter((c) =>
      (charity ? c.model === 'charity' : category === 'all' || c.category === category) &&
      (status === 'all' || (status === 'closed' ? c.state === 'failed' || c.state === 'ended' : c.state === status)) &&
      (!q || `${c.title} ${c.summary}`.toLowerCase().includes(q)));
    const live = (c: Summary) => Number(c.state === 'live');
    const order: Record<Sort, (a: Summary, b: Summary) => number> = {
      featured: (a, b) => live(b) - live(a) || b.passes - a.passes || b.id - a.id,
      new: (a, b) => b.id - a.id,
      raised: (a, b) => total(b) - total(a),
      ending: (a, b) => live(b) - live(a) || a.deadline - b.deadline,
    };
    return found.sort(order[sort]);
  }, [items, charity, category, status, query, sort]);

  const categories = ['all', ...Object.keys(CATEGORY).filter((k) => items.some((c) => c.category === k))];
  const clear = () => {
    setCategory('all');
    setQuery('');
    setStatus('all');
  };

  return (
    <>
      <Hero passes={passes} charity={charity} />
      <section className="wrap campaigns" id="campaigns">
        <div className="campaigns-head">
          <h2>{charity ? 'Causes' : 'Campaigns'}</h2>
          <label className="search">
            <Icon name="search" size={18} />
            <input type="search" placeholder="Search" aria-label="Search campaigns" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
        <div className="filters">
          {!charity && (
            <div className="chips" role="group" aria-label="Category">
              {categories.map((k) => (
                <button key={k} type="button" className="chip" aria-pressed={category === k} onClick={() => setCategory(k)}>
                  {k === 'all' ? 'All' : CATEGORY[k]}
                </button>
              ))}
            </div>
          )}
          <div className="filters-right">
            <Dropdown label="Status" value={status} onChange={setStatus} options={[['all', 'All'], ['live', 'Live'], ['funded', 'Funded'], ['closed', 'Closed']]} />
            <Dropdown label="Sort" value={sort} onChange={setSort} options={[['featured', 'Featured'], ['new', 'Newest'], ['raised', 'Most raised'], ['ending', 'Ending soon']]} />
          </div>
        </div>

        {!list.data && list.error ? (
          <Notice title="The chain could not be read">
            <p>{list.error}</p>
            <Button kind="ink" onClick={list.reload}>Try again</Button>
          </Notice>
        ) : list.data && !shown.length ? (
          <Notice title={items.length ? 'Nothing matches' : 'No campaigns yet'}>
            {items.length > 0 && <Button kind="line" onClick={clear}>Clear the filters</Button>}
          </Notice>
        ) : (
          <div className={`grid${shown.length === 1 ? ' grid-one' : shown.length === 2 ? ' grid-two' : shown.length % 3 === 0 ? ' grid-tall' : shown.length % 3 === 2 ? ' grid-wide' : ''}`}>
            {shown.map((c, i) => (
              <Reveal key={c.id} delay={(i % 3) * 60} className="grid-cell">
                <CampaignCard c={c} lead={i === 0 && shown.length > 2 && shown.length % 3 !== 1} />
              </Reveal>
            ))}
          </div>
        )}
      </section>
      <Story faces={star ? faces(star) : []} />
      <Money />
    </>
  );
}
