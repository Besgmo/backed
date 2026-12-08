// Fetch everything the first screens need, then show the app already filled.
import '@fontsource-variable/mona-sans/standard.css';
import '@fontsource-variable/martian-mono/wdth.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { chain } from './chain';
import { loadDevConfig } from './config';
import { fetchKey } from './store';
import { settled, supported } from './pass/stage';
import { devAccounts, initWallet, walletStore } from './wallet';
import './styles.css';

const picture = (src: string) =>
  new Promise<void>((done) => {
    const img = new Image();
    img.onload = img.onerror = () => done();
    img.src = src;
  });

async function boot() {
  devAccounts.set(await loadDevConfig());
  initWallet();

  const address = walletStore.get().address;
  const reads = [
    fetchKey('stats', chain.stats),
    fetchKey('recent', chain.recent),
    fetchKey('list', chain.list).then((list) =>
      Promise.all([
        ...list.items.map((c) => picture(`covers/${c.art}.jpg`)),
        ...list.items.map((c) => fetchKey(`campaign:${c.id}`, () => chain.campaign(c.id))),
      ]),
    ),
    ...(address ? [fetchKey(`wallet:${address}`, () => chain.wallet(address)), fetchKey(`balance:${address}`, () => chain.balance(address))] : []),
    document.fonts.load('700 40px "Mona Sans Variable"'),
    document.fonts.load('500 20px "Martian Mono Variable"'),
  ];
  // A slow or silent node must not hold the app: screens report it themselves.
  await Promise.race([Promise.allSettled(reads), new Promise((done) => setTimeout(done, 6000))]);

  // The renderer and its shaders are made while the preloader still turns.
  supported();
  createRoot(document.getElementById('root')!).render(<App />);
  await Promise.race([settled(), new Promise((done) => setTimeout(done, 3000))]);
  document.getElementById('boot')?.classList.add('gone');
}

void boot();
