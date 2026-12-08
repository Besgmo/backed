const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

/** ugnot to GNOT, written for people. */
export const gnot = (u: number) => number.format(u / 1_000_000);
export const gnotShort = (u: number) => (u >= 100_000_000_000 ? compact.format(u / 1_000_000) : gnot(u));

export const tokens = (base: number, decimals: number) => number.format(base / 10 ** decimals);

export const short = (a: string) => (a.length > 16 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

export const percent = (c: { raised: number; matched: number; goal: number }) => Math.floor(((c.raised + c.matched) / c.goal) * 100);

export function timeLeft(deadline: number, now = Date.now() / 1000): string {
  const s = Math.max(0, Math.floor(deadline - now));
  if (s === 0) return 'Closed';
  if (s >= 2 * 86400) return `${Math.floor(s / 86400)} days left`;
  if (s >= 3600) return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min left`;
  if (s >= 60) return `${Math.floor(s / 60)} min left`;
  return `${s} s left`;
}

export const day = (unix: number) => new Date(unix * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function ago(unix: number, now = Date.now() / 1000): string {
  const s = Math.max(0, now - unix);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export const CATEGORY: Record<string, string> = {
  web3: 'Web3',
  startup: 'Startups',
  opensource: 'Open source',
  games: 'Games',
  creative: 'Creative',
  community: 'Community',
  charity: 'Charity',
};

export const MODEL: Record<string, string> = { goal: 'All or nothing', flexible: 'Flexible', charity: 'Charity' };

/** The rule of a campaign, in one sentence: what will happen to the money while it is open, what happened once closed. */
export function rule(c: { model: string; deadline: number; state?: string }): string {
  if (c.state === 'funded') return 'The goal was met, so the pledges go to the creator. Every pass stays with its holder.';
  if (c.state === 'failed') return 'The goal was missed. Each pass can take its GNOT back.';
  if (c.state === 'ended') {
    return c.model === 'charity' ? 'This campaign has closed. Every gift went straight to the recipient.'
      : 'This campaign has closed. Every pledge went straight to the creator.';
  }
  if (c.model === 'goal') return `The realm holds your GNOT. If the goal is not met by ${day(c.deadline)}, you take it back.`;
  if (c.model === 'charity') return 'Your GNOT goes straight to the recipient. A pass is a thank-you, with no reward or return.';
  return 'Your GNOT goes to the creator as soon as the block is confirmed. There is no refund.';
}
