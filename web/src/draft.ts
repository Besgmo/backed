// A campaign being written, checked with the same limits the realm enforces
// (contracts/r/backed/internal.gno), so that a refusal is seen before signing.
import type { Model } from './types';

export interface DraftTier { name: string; price: string; supply: string; perks: string }

export interface Draft {
  model: Model;
  title: string;
  summary: string;
  story: string;
  category: string;
  art: string;
  goal: string; // GNOT
  duration: number; // seconds
  recipient: string;
  website: string;
  roadmap: string;
  tiers: DraftTier[];
}

const link = (v: string) => !v.trim() || (v.trim().length <= 200 && /^https:\/\/[^\s"'<>()[\]`\\]+$/.test(v.trim()));
const amount = (v: string) => (/^\d+(\.\d{1,6})?$/.test(v.trim()) ? Number(v) : NaN);

export function checkDraft(d: Draft): Record<string, string> {
  const out: Record<string, string> = {};
  if (!d.title.trim()) out.title = 'Give it a title.';
  if (!d.summary.trim()) out.summary = 'Say what it is in one line.';
  if (!d.story.trim()) out.story = 'Tell the story.';
  const goal = amount(d.goal);
  if (!(goal >= 1 && goal <= 1_000_000_000)) out.goal = 'A goal from 1 to 1,000,000,000 GNOT.';
  if (d.recipient.trim() && !/^g1[0-9a-z]{38}$/.test(d.recipient.trim())) out.recipient = 'This is not a Gno address.';
  if (!link(d.website)) out.website = 'A plain https link.';
  if (!link(d.roadmap)) out.roadmap = 'A plain https link.';
  if (d.art.includes('://') && !(d.art.startsWith('https://') && link(d.art))) out.art = 'A plain https link.';

  let last = 0;
  d.tiers.forEach((t, i) => {
    const price = amount(t.price);
    if (!t.name.trim() || t.name.includes('|')) out[`name${i}`] = 'Name this tier, without “|”.';
    if (!(price >= 1 && price <= 1_000_000)) out[`price${i}`] = 'From 1 to 1,000,000.';
    else if (price <= last) out[`price${i}`] = 'More than the tier before.';
    else last = price;
    if (t.supply && Number(t.supply) > 10_000) out[`supply${i}`] = 'At most 10,000.';
    if (!t.perks.trim() || t.perks.includes('|')) out[`perks${i}`] = 'Say what the pass opens, without “|”.';
  });
  return out;
}

/** The realm's tier format: one line per tier, name|price in ugnot|supply|perks. */
export const tierSpec = (tiers: DraftTier[]) =>
  tiers.map((t) => `${t.name.trim()}|${Math.round(Number(t.price) * 1_000_000)}|${Number(t.supply) || 0}|${t.perks.trim()}`).join('\n');
