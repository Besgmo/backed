// Shapes of the realm's JSON reads (contracts/r/backed/query.gno).

export type Model = 'goal' | 'flexible' | 'charity';
export type CampaignState = 'live' | 'funded' | 'failed' | 'ended';
export type PledgeStatus = 'held' | 'confirmed' | 'refundable' | 'refunded';

export interface Tier {
  name: string;
  price: number; // ugnot
  supply: number; // 0 = unlimited
  minted: number;
  raised: number;
  perks: string;
}

export interface Summary {
  id: number;
  title: string;
  summary: string;
  category: string;
  model: Model;
  art: string;
  creator: string;
  recipient: string;
  goal: number;
  raised: number;
  matched: number;
  refunded: number;
  withdrawn: number;
  backers: number;
  passes: number;
  drops: number;
  createdAt: number;
  deadline: number;
  state: CampaignState;
  finalized: boolean;
  tiers: Tier[];
}

export interface Update { title: string; body: string; at: number; height: number }
export interface Gift { backer: string; amount: number; message: string; at: number; height: number }

export interface Pass {
  id: number;
  tier: number;
  edition: number;
  backer: string;
  holder: string;
  amount: number;
  at: number;
  height: number;
  status: PledgeStatus;
}

export interface Drop {
  id: number;
  campaign: number;
  title: string;
  token: string;
  symbol: string;
  decimals: number;
  perTier: number[];
  snapshot: number;
  eligible: number;
  claimed: number;
  pool: number;
  paid: number;
  returned: number;
  openedAt: number;
  deadline: number;
  open: boolean;
}

export interface Match { sponsor: string; name: string; budget: number; used: number; returned: number }

export interface Campaign extends Summary {
  story: string;
  website: string;
  roadmap: string;
  match: Match | null;
  updates: Update[];
  passList: Pass[];
  gifts: Gift[];
  dropList: Drop[];
  record: { campaigns: number; funded: number; failed: number };
}

export interface Reward {
  drop: number;
  title: string;
  symbol: string;
  decimals: number;
  amount: number;
  state: 'open' | 'claimed' | 'closed' | 'none';
  deadline: number;
}

export interface WalletPass extends Pass {
  campaign: number;
  title: string;
  art: string;
  category: string;
  model: Model;
  state: CampaignState;
  deadline: number;
  tierName: string;
  perks: string;
  supply: number;
  rewards: Reward[];
}

export interface Wallet {
  address: string;
  time: number;
  passes: WalletPass[];
  moved: WalletPass[];
  gifts: { campaign: number; title: string; amount: number; at: number }[];
  created: Summary[];
  totals: { confirmed: number; held: number; refundable: number; refunded: number; given: number };
}

export interface Recent {
  id: number;
  campaign: number;
  title: string;
  tier: number;
  tierName: string;
  edition: number;
  backer: string;
  amount: number;
  at: number;
}

export interface Stats {
  campaigns: number;
  passes: number;
  drops: number;
  raised: number;
  held: number;
  height: number;
  time: number;
  collection: string;
  realm: string;
}
