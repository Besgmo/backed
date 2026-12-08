// What a creator or anyone may do with a campaign, said the same way everywhere.
import { gnot, short } from './format';
import type { Summary } from './types';
import { propose } from './wallet';

export const needsClosing = (c: Summary) => c.model === 'goal' && !c.finalized && c.deadline * 1000 <= Date.now();
export const payable = (c: Summary) => c.raised + c.matched - c.withdrawn;
export const canPayOut = (c: Summary, me: string) =>
  c.model === 'goal' && c.finalized && c.state === 'funded' && payable(c) > 0 && (me === c.creator || me === c.recipient);

export const closeCampaign = (c: Summary) => propose({
  calls: [{ realm: 'backed', func: 'Finalize', args: [c.id] }],
  title: `Close ${c.title}`,
  lines: [['Outcome', c.raised + c.matched >= c.goal ? 'Funded' : 'Not funded, refunds open']],
  note: 'Anyone may close a campaign after its deadline: the outcome depends only on the amounts.',
  action: 'Sign and close',
  done: 'The campaign is closed',
});

export const payOut = (c: Summary) => propose({
  calls: [{ realm: 'backed', func: 'Withdraw', args: [c.id] }],
  title: `Pay out ${c.title}`,
  lines: [['Amount', `${gnot(payable(c))} GNOT`], ['To', short(c.recipient)]],
  note: 'The realm pays the recipient set when the campaign was created. This works once.',
  action: 'Sign and pay out',
  done: 'Paid to the recipient',
});
