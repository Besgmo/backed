// Review, sign, confirm. Nothing is signed until the button here is pressed,
// and success is shown only after the block holds the transaction.
import { useEffect, useRef } from 'react';
import { CONFIG } from './config';
import { gnot, short } from './format';
import { FLAME, MARK } from './pass/paint';
import { PassView } from './pass/PassView';
import { useStore } from './store';
import { Button, Copy, Icon, Mark } from './ui';
import { closeTx, feeOf, sign, switchNetwork, txStore, walletStore } from './wallet';

/** The mark takes a punch and the disc falls out of it. */
function Punched() {
  return (
    <svg className="punched" width="66" height="84" viewBox="0 0 44 56" aria-hidden="true">
      <mask id="punch">
        <rect width="44" height="56" fill="#fff" />
        <circle className="hole" cx="16" cy="36" r="7" fill="#000" />
      </mask>
      <path d={MARK} fill={FLAME} mask="url(#punch)" />
      <circle className="chad" cx="16" cy="36" r="6.4" fill={FLAME} />
    </svg>
  );
}

export function TxSheet() {
  const tx = useStore(txStore);
  const wallet = useStore(walletStore);
  const dialog = useRef<HTMLDivElement>(null);
  const { intent, phase } = tx;
  const open = phase !== 'idle' && !!intent;

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && closeTx();
    document.addEventListener('keydown', key);
    document.documentElement.classList.add('locked');
    return () => {
      document.removeEventListener('keydown', key);
      document.documentElement.classList.remove('locked');
      before?.focus?.();
    };
  }, [open]);

  if (!open || !intent) return null;
  const busy = phase === 'signing' || phase === 'pending';
  const sent = intent.calls.reduce((sum, c) => sum + (c.send ?? 0), 0);
  const signer = CONFIG.devSigner ? `test account “${wallet.account}”` : 'Adena';
  const pass = intent.pass;
  const done = phase === 'confirmed';
  const next = pass ? { label: 'See my passes', href: '#/passes' } : intent.next?.(tx.result);

  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && closeTx()}>
      <div className={`sheet${done && pass ? ' sheet-pass' : ''}`} role="dialog" aria-modal="true" aria-labelledby="tx-title" tabIndex={-1} ref={dialog}>
        {!busy && (
          <button type="button" className="sheet-close" onClick={closeTx} aria-label="Close">
            <Icon name="close" />
          </button>
        )}

        {done ? (
          <div className="sheet-done" aria-live="polite">
            {pass ? (
              <div className="minted">
                <PassView float face={{
                  tier: pass.tier, tierName: pass.tierName, title: pass.title,
                  edition: `No. ${pass.edition}${pass.supply ? ` of ${pass.supply}` : ''}`,
                  amount: `${gnot(pass.amount)} GNOT`, foot: `Pass ${tx.result || '—'} · block ${tx.height}`,
                }} />
              </div>
            ) : (
              <Punched />
            )}
            <h2 id="tx-title">{intent.done}</h2>
            <p className="muted">Confirmed in block {tx.height}.</p>
            {tx.hash && <Copy value={tx.hash} label={`tx ${short(tx.hash)}`} />}
            <div className="sheet-actions">
              {next && <Button kind="ink" wide href={next.href} onClick={closeTx}>{next.label}</Button>}
              <Button kind={next ? 'line' : 'ink'} wide onClick={closeTx}>Done</Button>
            </div>
          </div>
        ) : (
          <>
            {pass ? (
              <div className="sheet-preview">
                <PassView float tilt={[-0.04, -0.32]} face={{
                  tier: pass.tier, tierName: pass.tierName, title: pass.title,
                  edition: `No. ${pass.edition}${pass.supply ? ` of ${pass.supply}` : ''}`,
                  amount: `${gnot(pass.amount)} GNOT`, foot: 'Minted when you sign',
                }} />
                <h2 id="tx-title">{intent.title}</h2>
              </div>
            ) : (
              <h2 id="tx-title">{intent.title}</h2>
            )}
            <dl className="facts">
              {intent.lines.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
              {sent > 0 && (
                <div className="facts-total">
                  <dt>You send</dt>
                  <dd>{gnot(sent)} GNOT</dd>
                </div>
              )}
              <div>
                <dt>Network fee</dt>
                <dd>about {gnot(feeOf(intent))} GNOT</dd>
              </div>
            </dl>
            <p className="muted">{intent.note}</p>

            <div aria-live="polite">
              {phase === 'rejected' && <p className="warn">You declined the signature. Nothing was sent.</p>}
              {phase === 'failed' && <p className="warn">{tx.reason} Nothing changed, apart from the fee if the block took the call.</p>}
              {wallet.phase === 'missing' && <p className="warn">{wallet.message} <a href="https://adena.app" target="_blank" rel="noreferrer">Get Adena</a></p>}
              {wallet.phase === 'wrongNetwork' && <p className="warn">Adena is on {wallet.chainId || 'another network'}. Backed runs on {CONFIG.chainId}.</p>}
              {wallet.phase === 'idle' && wallet.message && <p className="warn">{wallet.message}</p>}
            </div>

            <div className="sheet-actions">
              {busy ? (
                <div className="waiting">
                  <span className="spinner" aria-hidden="true"><Mark size={22} /></span>
                  <span>{phase === 'signing' ? `Waiting for ${signer}` : 'Waiting for the block'}</span>
                </div>
              ) : wallet.phase === 'wrongNetwork' ? (
                <Button kind="ink" big wide onClick={() => void switchNetwork()}>Switch to {CONFIG.chainName}</Button>
              ) : (
                <Button kind="money" big wide onClick={() => void sign()}>
                  {phase === 'failed' || phase === 'rejected' ? 'Try again' : intent.action}
                </Button>
              )}
              <p className="fine">Signed by {signer} on {CONFIG.chainName}. Test GNOT has no value.</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
