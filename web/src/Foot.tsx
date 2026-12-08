// The footer: a flame field with calm link columns over the wordmark, which runs edge to edge and flat.
// Composition after the footer of fluz.app (columns, giant wordmark, one legal line); nothing stands on the letters.
import { useEffect, useRef } from 'react';
import { chain } from './chain';
import { CONFIG, CREDIT } from './config';
import { LETTERS, WORD_TALL, WORD_WIDTH } from './pass/wordmark';
import { useRead } from './store';
import { Button, Copy } from './ui';

/** "Backed" drawn from the font's own outlines. Its letters rise into place the first time they are seen. */
function Wordmark() {
  const box = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = box.current!;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      el.classList.add('up');
      seen.disconnect();
    }, { threshold: 0.35 });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  // The round letters dip a little under the baseline, hence the room below.
  return (
    <svg ref={box} className="foot-word" viewBox={`0 ${-WORD_TALL - 12} ${WORD_WIDTH} ${WORD_TALL + 28}`} role="img" aria-label="Backed">
      {LETTERS.map((letter, i) => (
        <g key={i} transform={`translate(${letter.x} 0)`}>
          <path d={letter.d} style={{ transitionDelay: `${i * 55}ms` }} />
        </g>
      ))}
    </svg>
  );
}

export function Foot() {
  const stats = useRead('stats', chain.stats);
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="foot-top">
          <p>Back it early.<br />Keep the pass.</p>
          <div className="foot-actions">
            <Button kind="ink" big href="#/" onClick={() => requestAnimationFrame(() => document.getElementById('campaigns')?.scrollIntoView({ behavior: 'smooth' }))}>
              See what is open
            </Button>
            <Button kind="line" big href="#/create">Start a campaign</Button>
          </div>
        </div>
        <div className="foot-grid">
          <nav aria-label="For backers">
            <h3>Back</h3>
            <a href="#/">Campaigns</a>
            <a href="#/charity">Charity</a>
            <a href="#/passes">Claim center</a>
          </nav>
          <nav aria-label="For creators">
            <h3>Create</h3>
            <a href="#/create">Start a campaign</a>
            <a href="#/studio">Studio</a>
          </nav>
          <nav aria-label="On chain">
            <h3>On chain</h3>
            {CONFIG.gnoweb && CONFIG.realm ? (
              <a href={`${CONFIG.gnoweb}/${CONFIG.realm.replace('gno.land/', '')}`} target="_blank" rel="noreferrer">Contract on GnoWeb</a>
            ) : null}
            <a href="https://gno.land" target="_blank" rel="noreferrer">Gno.land</a>
            {CONFIG.realm && <Copy value={CONFIG.realm} label="Contract path" />}
          </nav>
          <div className="foot-live">
            <h3>{CONFIG.devSigner ? 'Local test chain' : CONFIG.chainName}</h3>
            <strong>{stats.data ? stats.data.passes : '–'}</strong>
            <p>passes minted{stats.data ? `, at block ${stats.data.height.toLocaleString('en-US')}` : ''}</p>
          </div>
        </div>
      </div>
      <Wordmark />
      <div className="wrap foot-legal">
        <p>
          An independent hackathon project. Passes are keepsakes and perks, not shares. Test GNOT has no value
          {CONFIG.devSigner ? ', and the campaigns on this local chain are invented' : ''}.
        </p>
        <p>
          <a href="https://dorahacks.io/build/53730" target="_blank" rel="noreferrer">Our entry on DoraHacks</a>
          {' · '}
          <a href="https://youtu.be/LiyVNgFgV3g" target="_blank" rel="noreferrer">Demo video</a>
        </p>
        {CREDIT && <p>{CREDIT}</p>}
      </div>
    </footer>
  );
}
