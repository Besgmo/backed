import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

// A signer for the throwaway local chain only: it runs gnokey with the test keys
// that scripts/localnet.mjs made. It exists only in `vite dev` with
// BACKED_DEV_SIGNER=1, answers only this computer and refuses any other chain.
function devSigner(): Plugin {
  const WRITE: Record<string, string[]> = {
    backed: ['CreateCampaign', 'Back', 'Donate', 'Finalize', 'Withdraw', 'Refund', 'PostUpdate', 'FundMatch', 'ReclaimMatch',
      'OpenDrop', 'ClaimDrop', 'ReclaimDrop', 'TransferPass'],
    tidetoken: ['Faucet', 'Approve'],
    backstage: ['Sign'],
  };
  return {
    name: 'backed-dev-signer',
    apply: 'serve',
    async configureServer(server) {
      if (process.env.BACKED_DEV_SIGNER !== '1') return;
      const lib = await import(new URL('../scripts/lib/chain.mjs', import.meta.url).href);
      server.middlewares.use('/__dev', async (req, res) => {
        const send = (code: number, body: unknown) => {
          res.statusCode = code;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(body));
        };
        try {
          const state = lib.state();
          if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(state.rpc) || state.chainId !== 'dev') return send(403, { error: 'local chain only' });
          if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? '')) return send(403, { error: 'this computer only' });
          if (req.method === 'GET' && req.url?.startsWith('/state')) {
            const accounts = Object.entries(state.accounts).filter(([n]) => n !== 'deployer').map(([name, address]) => ({ name, address }));
            return send(200, { pkg: state.pkg, rpc: state.rpc, chainId: state.chainId, accounts });
          }
          if (req.method === 'POST' && req.url?.startsWith('/call')) {
            if (!String(req.headers['content-type']).startsWith('application/json')) return send(415, { error: 'json only' });
            let raw = '';
            for await (const chunk of req) raw += chunk;
            const { account, realm, func, args, send: coins, gas } = JSON.parse(raw);
            if (!(account in state.accounts) || account === 'deployer') return send(400, { error: 'unknown test account' });
            if (!WRITE[realm]?.includes(func)) return send(400, { error: 'unknown function' });
            if (!Array.isArray(args) || !Number.isSafeInteger(coins) || coins < 0) return send(400, { error: 'bad arguments' });
            const out = await lib.call(account, state.pkgs[realm], func, args.map(String), { send: coins, gas: Number(gas) || 60_000_000 });
            return send(200, { ok: out.ok, hash: out.hash, height: out.height, ret: out.ret, reason: out.reason, cost: out.cost });
          }
          return send(404, { error: 'not found' });
        } catch (e) {
          return send(500, { error: e instanceof Error ? e.message : String(e) });
        }
      });
    },
  };
}

// The read-only preview: a snapshot of a local chain ships beside the app and
// search engines are asked to keep out. Built with `vite build --mode demo`.
function demoPreview(): Plugin {
  return {
    name: 'backed-demo',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'snapshot.json', source: readFileSync(new URL('./demo/snapshot.json', import.meta.url)) });
    },
    transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' }, injectTo: 'head' }],
  };
}

export default defineConfig(({ mode }) => ({
  root,
  base: './',
  plugins: [react(), devSigner(), ...(mode === 'demo' ? [demoPreview()] : [])],
  define: { 'import.meta.env.VITE_DEMO': JSON.stringify(mode === 'demo' ? '1' : '') },
  server: { host: '127.0.0.1', fs: { allow: [root, fileURLToPath(new URL('..', import.meta.url))] } },
  build: { sourcemap: false, chunkSizeWarningLimit: 900 },
}));
