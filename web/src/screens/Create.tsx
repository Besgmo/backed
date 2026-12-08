// A new campaign. The passes on the right are the ones backers will receive:
// they change as the form is filled.
import { useEffect, useState, type ReactNode } from 'react';
import { MODEL, day, gnot, rule, short } from '../format';
import { SKINS, type Face } from '../pass/paint';
import { PassView } from '../pass/PassView';
import { useStore } from '../store';
import type { Model } from '../types';
import { Button, Cover, Dropdown, Icon } from '../ui';
import { checkDraft, tierSpec, type Draft, type DraftTier } from '../draft';
import { connect, propose, walletStore } from '../wallet';

const COVERS = ['field-notes', 'kiln', 'lanternfall', 'tidewatch', 'paper-orchestra', 'night-shelf'];

const MODELS: [Model, string, string][] = [
  ['goal', 'All or nothing', 'The realm holds every pledge until the deadline. If the goal is missed, backers take theirs back.'],
  ['flexible', 'Flexible', 'Each pledge is forwarded to you in the block that confirms it. There are no refunds.'],
  ['charity', 'Charity', 'Gifts of any size go straight to the cause. Passes are thank-yous with no token rewards.'],
];

const NAMES = ['Supporter', 'Backer', 'Patron', 'Founder'];

const BLANK: Draft = {
  model: 'goal', title: '', summary: '', story: '', category: 'opensource', art: 'field-notes',
  goal: '1000', duration: 30 * 86400, recipient: '', website: '', roadmap: '',
  tiers: [
    { name: 'Supporter', price: '20', supply: '', perks: '' },
    { name: 'Backer', price: '60', supply: '', perks: '' },
  ],
};

const EXAMPLE: Draft = {
  model: 'goal', title: 'Quiet Radio', summary: 'A mesh radio for hikers that keeps working where phones do not.',
  story: 'Two radios, one valley, no network. Quiet Radio sends short messages and positions over a mesh that any other walker extends.\n\nThe goal pays for a first run of 200 radios and the open firmware.',
  category: 'startup', art: 'field-notes', goal: '1200', duration: 30 * 86400, recipient: '', website: 'https://example.org/quiet-radio', roadmap: '',
  tiers: [
    { name: 'Listener', price: '15', supply: '', perks: 'Every build note and your name in the firmware' },
    { name: 'Walker', price: '60', supply: '', perks: 'One radio from the first run' },
    { name: 'Relay', price: '180', supply: '50', perks: 'Two radios, early firmware and a vote on features' },
    { name: 'Summit', price: '500', supply: '10', perks: 'Name a relay on the map and join the field test' },
  ],
};

// What is being written stays in this browser until it is published or cleared.
const KEPT = 'backed.draft';

function kept(): Draft {
  try {
    const d = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as Partial<Draft> | null;
    if (d && typeof d.title === 'string' && Array.isArray(d.tiers) && d.tiers.length >= 1 && d.tiers.length <= 4) return { ...BLANK, ...d };
  } catch {
    // An unreadable draft is simply a blank one.
  }
  return BLANK;
}

const PARTS: Record<string, string> = { title: 'title', summary: 'one line', story: 'story', goal: 'goal', recipient: 'recipient', website: 'website', roadmap: 'roadmap', art: 'cover link', name: 'tier name', price: 'price', supply: 'copies' };

/** "title, story, Patron price and 2 more": what the errors are about, in words. */
function missing(keys: string[], tiers: DraftTier[]) {
  const words = keys.map((key) => {
    const [, part = key, i] = /^([a-z]+)(\d)?$/.exec(key) ?? [];
    if (i === undefined) return PARTS[part];
    const tier = tiers[Number(i)].name.trim() || NAMES[Number(i)];
    return part === 'perks' ? `what ${tier} opens` : `${tier} ${PARTS[part]}`;
  });
  return words.length > 3 ? `${words.slice(0, 3).join(', ')} and ${words.length - 3} more` : words.join(', ');
}

const days = (n: number) => n * 86400;
const DURATIONS: [number, string][] = [[600, '10 minutes (test)'], [days(7), '7 days'], [days(30), '30 days'], [days(90), '90 days']];
const CATEGORIES: [string, string][] = [['web3', 'Web3'], ['startup', 'Startups'], ['opensource', 'Open source'], ['games', 'Games'], ['creative', 'Creative'], ['community', 'Community']];

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className={`field${error ? ' invalid' : ''}`}>
      <span className="field-label"><span>{label}</span>{hint && <span className="field-hint">{hint}</span>}</span>
      {children}
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}

export function Create() {
  const wallet = useStore(walletStore);
  const [draft, setDraft] = useState<Draft>(kept);
  const [shown, setShown] = useState(0);
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setTier = (i: number, patch: Partial<DraftTier>) => setDraft((d) => ({ ...d, tiers: d.tiers.map((t, n) => (n === i ? { ...t, ...patch } : t)) }));
  useEffect(() => {
    if (draft === BLANK) localStorage.removeItem(KEPT);
    else localStorage.setItem(KEPT, JSON.stringify(draft));
  }, [draft]);
  const errors = checkDraft(draft);
  const open = Object.keys(errors);
  const err = (key: string) => (tried ? errors[key] : undefined);
  const at = Math.min(shown, draft.tiers.length - 1);
  const tier = draft.tiers[at];
  const title = draft.title.trim() || 'Your campaign';
  const deadline = Math.floor(Date.now() / 1000) + draft.duration;

  const face: Face = {
    tier: at,
    tierName: tier.name.trim() || NAMES[at],
    title,
    edition: `No. 1${Number(tier.supply) ? ` of ${Number(tier.supply)}` : ''}`,
    amount: `${tier.price.trim() || '0'} GNOT`,
    foot: 'Preview',
    perks: tier.perks,
  };

  const toFirst = () => {
    setTried(true);
    requestAnimationFrame(() => document.querySelector('.field.invalid')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  };

  const publish = async () => {
    if (open.length) return toFirst();
    setTried(true);
    if (walletStore.get().phase !== 'ready' && !(await connect())) return;
    const end = Math.floor(Date.now() / 1000) + draft.duration;
    const category = draft.model === 'charity' ? 'charity' : draft.category;
    propose({
      calls: [{
        realm: 'backed', func: 'CreateCampaign',
        args: [draft.title.trim(), draft.summary.trim(), draft.story.trim(), category, draft.model,
          Math.round(Number(draft.goal) * 1_000_000), end, draft.recipient.trim(), draft.website.trim(), draft.roadmap.trim(), draft.art.trim(), tierSpec(draft.tiers)],
      }],
      title: `Publish ${draft.title.trim()}`,
      lines: [
        ['Model', MODEL[draft.model]],
        ['Goal', `${gnot(Number(draft.goal) * 1_000_000)} GNOT`],
        ['Closes', draft.duration < 3600 ? 'in 10 minutes' : day(end)],
        ['Money goes to', short(draft.recipient.trim() || walletStore.get().address)],
        ['Passes', draft.tiers.map((t) => `${t.name.trim()} ${t.price}`).join(', ')],
      ],
      note: `${rule({ model: draft.model, deadline: end })} Prices and terms cannot be changed after publishing.`,
      action: 'Sign and publish',
      done: `${draft.title.trim()} is live`,
      next: (id) => ({ label: 'Open the campaign', href: `#/c/${id}` }),
      onDone: () => (setDraft(BLANK), setTried(false)),
    });
  };

  const custom = draft.art.startsWith('https://') || !COVERS.includes(draft.art);

  return (
    <div className="wrap page maker">
      <header className="page-head maker-head">
        <h1>Start a campaign</h1>
        <p>Set the terms once. Prices, tiers and the money rule are fixed on chain the moment you publish.</p>
        {draft === BLANK ? (
          <button type="button" className="quiet-button" onClick={() => (setDraft(EXAMPLE), setShown(2), setTried(false))}>Fill it with an example</button>
        ) : (
          <p className="draft-state">
            <Icon name="check" size={15} />Draft saved in this browser
            <button type="button" className="quiet-button" onClick={() => (setDraft(BLANK), setShown(0), setTried(false))}>Start over</button>
          </p>
        )}
      </header>
      <div className="maker-form">

        <section>
          <h2>How the money moves</h2>
          <div className="models" role="radiogroup" aria-label="Funding model">
            {MODELS.map(([key, name, text]) => (
              <button key={key} type="button" role="radio" aria-checked={draft.model === key} className={`model model-${key}`} onClick={() => set({ model: key })}>
                <span className="model-check" aria-hidden="true"><Icon name="check" size={16} /></span>
                <strong>{name}</strong>
                <span>{text}</span>
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2>What you are making</h2>
          <Field label="Title" hint={`${draft.title.length} of 60`} error={err('title')}>
            <input value={draft.title} maxLength={60} placeholder="Quiet Radio" onChange={(e) => set({ title: e.target.value })} />
          </Field>
          <Field label="One line" hint={`${draft.summary.length} of 140`} error={err('summary')}>
            <input value={draft.summary} maxLength={140} placeholder="What it is, and who it is for" onChange={(e) => set({ summary: e.target.value })} />
          </Field>
          <Field label="Story" hint="A blank line starts a new paragraph" error={err('story')}>
            <textarea value={draft.story} maxLength={2400} rows={6} placeholder="What the money pays for, and what backers get" onChange={(e) => set({ story: e.target.value })} />
          </Field>
          {draft.model !== 'charity' && (
            <div className="field">
              <span className="field-label"><span>Category</span></span>
              <Dropdown label="Category" value={draft.category} options={CATEGORIES} onChange={(category) => set({ category })} />
            </div>
          )}
          <div className="field">
            <span className="field-label"><span>Cover</span></span>
            <div className="covers" role="radiogroup" aria-label="Cover">
              {COVERS.map((art) => (
                <button key={art} type="button" role="radio" aria-checked={draft.art === art} aria-label={art.replace('-', ' ')} onClick={() => set({ art })}>
                  <img src={`covers/${art}.jpg`} alt="" />
                </button>
              ))}
            </div>
          </div>
          <Field label="Or your own picture" hint="An https link" error={err('art')}>
            <input value={custom ? draft.art : ''} placeholder="https://" onChange={(e) => set({ art: e.target.value || 'field-notes' })} />
          </Field>
        </section>

        <section>
          <h2>Goal and deadline</h2>
          <div className="pair">
            <Field label="Goal, GNOT" error={err('goal')}>
              <input inputMode="decimal" value={draft.goal} onChange={(e) => set({ goal: e.target.value.replace(',', '.') })} />
            </Field>
            <div className="field">
              <span className="field-label"><span>Open for</span></span>
              <div className="choices" role="radiogroup" aria-label="Open for">
                {DURATIONS.map(([seconds, label]) => (
                  <button key={seconds} type="button" role="radio" className="chip" aria-checked={draft.duration === seconds} aria-pressed={draft.duration === seconds} onClick={() => set({ duration: seconds })}>{label}</button>
                ))}
              </div>
            </div>
          </div>
          <Field label="Recipient" hint="Leave empty to receive it yourself" error={err('recipient')}>
            <input className="mono-input" value={draft.recipient} placeholder="g1…" spellCheck={false} onChange={(e) => set({ recipient: e.target.value })} />
          </Field>
          <div className="pair">
            <Field label="Website" hint="Optional" error={err('website')}>
              <input value={draft.website} placeholder="https://" onChange={(e) => set({ website: e.target.value })} />
            </Field>
            <Field label="Roadmap" hint="Optional" error={err('roadmap')}>
              <input value={draft.roadmap} placeholder="https://" onChange={(e) => set({ roadmap: e.target.value })} />
            </Field>
          </div>
        </section>

        <section>
          <h2>The passes</h2>
          <p className="quiet">One to four, cheapest first. Each has its own card.</p>
          <div className="tier-edits">
            {draft.tiers.map((t, i) => (
              <fieldset key={i} className={`tier-edit${i === at ? ' on' : ''}`} onFocus={() => setShown(i)}>
                <legend className="sr-only">Tier {i + 1}</legend>
                <div className="tier-edit-head">
                  <i className="swatch" style={{ background: SKINS[i].swatch }} />
                  <strong>{t.name.trim() || NAMES[i]}</strong>
                  {draft.tiers.length > 1 && (
                    <button type="button" className="quiet-button" onClick={() => set({ tiers: draft.tiers.filter((_, n) => n !== i) })}>Remove</button>
                  )}
                </div>
                <div className="triple">
                  <Field label="Name" error={err(`name${i}`)}>
                    <input value={t.name} maxLength={24} onChange={(e) => setTier(i, { name: e.target.value })} />
                  </Field>
                  <Field label="Price, GNOT" error={err(`price${i}`)}>
                    <input inputMode="decimal" value={t.price} onChange={(e) => setTier(i, { price: e.target.value.replace(',', '.') })} />
                  </Field>
                  <Field label="Copies" error={err(`supply${i}`)}>
                    <input inputMode="numeric" value={t.supply} placeholder="No limit" onChange={(e) => setTier(i, { supply: e.target.value.replace(/\D/g, '') })} />
                  </Field>
                </div>
                <Field label="What it opens" error={err(`perks${i}`)}>
                  <input value={t.perks} maxLength={240} placeholder="Access, thanks, a vote, a copy" onChange={(e) => setTier(i, { perks: e.target.value })} />
                </Field>
              </fieldset>
            ))}
          </div>
          {draft.tiers.length < 4 && (
            <button type="button" className="add-tier" onClick={() => {
              const last = Number(draft.tiers.at(-1)!.price) || 10;
              set({ tiers: [...draft.tiers, { name: NAMES[draft.tiers.length], price: String(Math.round(last * 3)), supply: '', perks: '' }] });
              setShown(draft.tiers.length);
            }}>
              <Icon name="plus" />Add a tier
            </button>
          )}
        </section>

        <div className="maker-go">
          <Button kind="money" big wide onClick={() => void publish()}>Publish the campaign</Button>
          {open.length > 0 ? (
            <button type="button" className={`still${tried ? ' warn' : ''}`} onClick={toFirst}>Still to fill: {missing(open, draft.tiers)}</button>
          ) : (
            <p className="fine">{wallet.phase === 'ready' ? 'You review every term before signing.' : 'You connect your wallet and review every term before signing.'}</p>
          )}
        </div>
      </div>

      <aside className="maker-preview" aria-label="Preview">
        <div className="maker-stage">
          <PassView face={face} float />
          <div className="maker-tiers">
            {draft.tiers.map((t, i) => (
              <button key={i} type="button" aria-pressed={i === at} onClick={() => setShown(i)}>
                <i className="swatch" style={{ background: SKINS[i].swatch }} />
                <span>{t.name.trim() || NAMES[i]}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="maker-card">
          <Cover key={draft.art} art={draft.art} />
          <div>
            <strong>{title}</strong>
            <span>{draft.summary.trim() || 'Your one line appears here.'}</span>
            <span className="maker-terms">{gnot((Number(draft.goal) || 0) * 1_000_000)} GNOT goal · {draft.duration < 3600 ? '10 minutes' : `until ${day(deadline)}`}</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
