# Run it locally

## Needs

- Node 24
- `gno`, `gnoland` and `gnokey` **v1.8.0**, and a checkout of `gnolang/gno` at the same version

The scripts find them on `PATH` (set `GNOROOT` to the checkout), or under `~/backed-work/tc`
(`BACKED_WORK` moves that folder). Tests use `~/backed-work/gnotest` in the same way.

## Chain and sample data

```bash
node scripts/localnet.mjs   # a fresh chain on 127.0.0.1:26757, publishes the three realms
node scripts/seed.mjs       # six invented campaigns, about six minutes (two have to reach a deadline)
```

Every start is a new chain. The test keys are generated outside the repository, have an empty
password and exist nowhere else.

## App

```bash
cd web
npm install
BACKED_DEV_SIGNER=1 npm run dev      # http://127.0.0.1:4750
```

The header says "Local chain · sample data". The wallet menu switches between the test accounts.

## Tests

```bash
bash scripts/test.sh -v       # realm tests (gno test)
cd web && npm test            # web unit tests
cd web && npm run typecheck
node scripts/e2e.mjs          # the whole money cycle on the running local chain, about five minutes
```

## Read-only preview

```bash
node scripts/snapshot.mjs     # records the seeded chain into web/demo/snapshot.json
cd web && npm run build:demo  # static site in web/dist-demo; nothing can be signed there
```
