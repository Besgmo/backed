// The frame around every screen: header, tab bar, footer, theme and wallet.
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { chain } from './chain';
import { CONFIG } from './config';
import { Foot } from './Foot';
import { gnot, short } from './format';
import { calm } from './pass/stage';
import { parse, type Route } from './router';
import { Campaign } from './screens/Campaign';
import { Create } from './screens/Create';
import { Explore } from './screens/Explore';
import { Passes } from './screens/Passes';
import { Studio } from './screens/Studio';
import { useRead, useStore } from './store';
import { TxSheet } from './TxSheet';
import { Button, Copy, Icon, Mark } from './ui';
import { closeTx, connect, devAccounts, disconnect, selectDevAccount, walletStore } from './wallet';

const NAV: [string, string, 'compass' | 'heart' | 'pass' | 'studio', Route['name']][] = [
  ['#/', 'Explore', 'compass', 'explore'],
  ['#/charity', 'Charity', 'heart', 'charity'],
  ['#/passes', 'Claim center', 'pass', 'passes'],
  ['#/studio', 'Studio', 'studio', 'studio'],
];

const withTransition = (change: () => void) => {
  if (document.startViewTransition && !calm()) document.startViewTransition(() => flushSync(change));
  else change();
};

function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  const places = useRef(new Map<string, number>());
  const at = useRef(location.hash);
  useEffect(() => {
    history.scrollRestoration = 'manual';
    const change = () => {
      closeTx();
      places.current.set(at.current, scrollY);
      at.current = location.hash;
      const next = parse(location.hash);
      withTransition(() => {
        setRoute(next);
        // A list is returned to where it was left; a page opens at its top.
        const y = next.name === 'campaign' ? 0 : places.current.get(location.hash) ?? 0;
        requestAnimationFrame(() => scrollTo({ top: y, behavior: 'instant' }));
      });
    };
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);
  return route;
}

function ThemeSwitch() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? 'light');
  const flip = (e: React.MouseEvent) => {
    const next = theme === 'dark' ? 'light' : 'dark';
    const root = document.documentElement;
    root.style.setProperty('--from-x', `${e.clientX}px`);
    root.style.setProperty('--from-y', `${e.clientY}px`);
    const apply = () => {
      root.dataset.theme = next;
      localStorage.setItem('backed.theme', next);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#12100e' : '#f4f1ea');
      setTheme(next);
    };
    if (document.startViewTransition && !calm()) {
      root.classList.add('theming');
      void document.startViewTransition(() => flushSync(apply)).finished.finally(() => root.classList.remove('theming'));
    } else apply();
  };
  return (
    <button type="button" className="theme" onClick={flip} aria-label={theme === 'dark' ? 'Use the light theme' : 'Use the dark theme'}>
      <svg className={`sunmoon${theme === 'dark' ? ' night' : ''}`} width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <mask id="crescent">
          <rect width="24" height="24" fill="#fff" />
          <circle className="bite" cx="25" cy="2" r="7.5" fill="#000" />
        </mask>
        <circle className="core" cx="12" cy="12" r="5" fill="currentColor" mask="url(#crescent)" />
        <path className="rays" d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3 7 7m10 10 1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

function Wallet() {
  const wallet = useStore(walletStore);
  const accounts = useStore(devAccounts);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const balance = useRead(wallet.address ? `balance:${wallet.address}` : '', () => chain.balance(wallet.address));

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  if (wallet.phase !== 'ready') {
    return (
      <div className="wallet">
        <Button kind="ink" onClick={() => void connect()} disabled={wallet.phase === 'connecting'}>
          {wallet.phase === 'connecting' ? 'Connecting' : 'Connect'}
        </Button>
        {wallet.message && <p className="wallet-note" role="alert">{wallet.message}</p>}
      </div>
    );
  }
  return (
    <div className="wallet" ref={root}>
      <button type="button" className="wallet-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="avatar" style={{ ['--hue' as string]: wallet.address.charCodeAt(5) * 29 + wallet.address.charCodeAt(9) * 7 }} />
        <span className="wallet-who">
          <strong>{balance.data === undefined ? '…' : `${gnot(Math.floor(balance.data / 1_000_000) * 1_000_000)} GNOT`}</strong>
          <span className="mono">{wallet.account ?? short(wallet.address)}</span>
        </span>
        <Icon name="down" size={16} />
      </button>
      <div className={`menu${open ? ' open' : ''}`}>
        <Copy value={wallet.address} label={short(wallet.address)} />
        {CONFIG.devSigner ? (
          <>
            <p className="fine">Local test accounts</p>
            <ul>
              {accounts.filter((a) => a.name !== 'deployer').map((a) => (
                <li key={a.name}>
                  <button type="button" onClick={() => (selectDevAccount(a.name), setOpen(false))}>
                    <span>{a.name}</span>
                    {a.name === wallet.account && <Icon name="check" size={16} />}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Button kind="line" wide onClick={() => (disconnect(), setOpen(false))}>Disconnect</Button>
        )}
      </div>
    </div>
  );
}

export function App() {
  const route = useRoute();
  const section = route.name === 'campaign' ? 'explore' : route.name === 'create' ? 'studio' : route.name;
  const active = NAV.findIndex(([, , , name]) => name === section);
  const pill = useRef<HTMLSpanElement>(null);
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    const move = () => {
      const link = nav.current?.querySelectorAll('a')[active];
      if (!link || !pill.current) return pill.current?.style.setProperty('opacity', '0');
      pill.current.style.cssText = `opacity:1;width:${link.offsetWidth}px;transform:translateX(${link.offsetLeft}px)`;
    };
    move();
    addEventListener('resize', move);
    return () => removeEventListener('resize', move);
  }, [active]);

  useEffect(() => {
    const solid = () => document.documentElement.classList.toggle('scrolled', scrollY > 8);
    solid();
    addEventListener('scroll', solid, { passive: true });
    return () => removeEventListener('scroll', solid);
  }, []);

  return (
    <>
      <header className="top">
        <div className="wrap top-in">
          <a className="brand" href="#/">
            <Mark size={30} />
            <span>Backed</span>
          </a>
          <nav className="nav" ref={nav} aria-label="Main">
            <span className="nav-pill" ref={pill} aria-hidden="true" />
            {NAV.map(([to, label], i) => (
              <a key={to} href={to} aria-current={i === active ? 'page' : undefined}>{label}</a>
            ))}
          </nav>
          <div className="top-right">
            <span className="network"><i />{CONFIG.devSigner ? 'Local chain · sample data' : CONFIG.chainName}</span>
            <a className="top-start" href="#/create"><Icon name="plus" size={17} />Start a campaign</a>
            <ThemeSwitch />
            <Wallet />
          </div>
        </div>
      </header>

      <main>
        {route.name === 'campaign' ? <Campaign key={route.id} id={route.id} />
          : route.name === 'passes' ? <Passes />
            : route.name === 'create' ? <Create />
              : route.name === 'studio' ? <Studio />
                : <Explore key={route.name} charity={route.name === 'charity'} />}
      </main>

      <Foot />

      <nav className="tabs" aria-label="Sections">
        <span className="tabs-pill" style={{ transform: `translateX(${Math.max(0, active) * 100}%)` }} aria-hidden="true" />
        {NAV.map(([to, label, icon], i) => (
          <a key={to} href={to} aria-current={i === active ? 'page' : undefined}>
            <Icon name={icon} size={22} />
            <span>{label === 'Claim center' ? 'My passes' : label}</span>
          </a>
        ))}
      </nav>

      <TxSheet />
    </>
  );
}
