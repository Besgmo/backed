# Backed

**Back it early. Keep the pass.** Reward crowdfunding on Gno.land.

A backer picks a tier and sends GNOT. In the same transaction the realm mints a numbered pass (GRC721)
that records the campaign, the tier, the number, the amount and the block. The pass is what later
claims reward drops, opens perks in other realms and, if a goal is missed, shows the refund.

**Live:** <https://backed.click>, with the realm [`gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/backed`](https://onyx.testnets.gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/backed) on the Onyx
testnet (`onyx-1`).

**Demo video:** <https://youtu.be/LiyVNgFgV3g> (recorded on a local test chain, before the Onyx deployment).
**Hackathon entry:** <https://dorahacks.io/build/53730>.

**Status:** published on 8 December 2026. Create, pledge, close, payout, reward drop, claim and refund have been
signed with the real Adena extension on Onyx ([record](docs/DEMO.md#record-of-the-public-run)). A flexible pledge and a charity
gift have run there too. Sponsor matching and the members’ wall have run in local tests only.

## Check it on chain (read only)

- In GnoWeb: [campaigns](https://onyx.testnets.gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/backed), [a funded campaign](https://onyx.testnets.gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/backed:campaign/2), [a pass](https://onyx.testnets.gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/backed:pass/1), [a reward drop](https://onyx.testnets.gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/backed:drop/1)
- Read functions that return JSON: `StatsJSON`, `ListJSON`, `CampaignJSON`, `RecentJSON`, `WalletJSON`, `DropJSON`

```bash
gnokey query vm/qeval -data "gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/backed.StatsJSON()" -remote https://rpc.onyx.testnets.gno.land:443
```

## What it does

- **Three campaign models,** each stated before anyone signs: *all or nothing* (held by the realm,
  refunded if the goal is missed), *flexible* (forwarded at once, no refund) and *charity* (any
  amount, thank-you passes, no token rewards).
- **One to four fixed tiers** with optional limited supply; terms cannot be edited after publishing.
- **Reward drops:** the creator funds a GRC20 pool in full; passes that exist at that moment are
  eligible; whoever holds a pass claims once; unclaimed tokens return after the window.
- **Sponsor matching:** one for one, up to a budget funded in advance.
- **Composability:** `r/backstage` is a separate realm that opens a wall to holders of high tiers.
- **Verifiable without the app:** pass pictures are drawn on chain, and `Render` gives every
  campaign, pass, drop and wallet a page in GnoWeb.

## Run it

Needs Node 24 and `gno`, `gnoland`, `gnokey` v1.8.0 with a matching checkout.

```bash
node scripts/localnet.mjs
node scripts/seed.mjs
cd web && npm install && BACKED_DEV_SIGNER=1 npm run dev   # http://127.0.0.1:4750
```

All campaigns in the sample data are invented. Test GNOT has no value.

## Tests

```bash
bash scripts/test.sh      # realm tests
cd web && npm test        # web tests
node scripts/e2e.mjs      # the money cycle and its refusals on a running local chain
```

## Read more

- [Setup](docs/SETUP.md)
- [Architecture](docs/ARCHITECTURE.md): realms, states, money
- [Security notes and known limits](docs/SECURITY.md)
- [Publishing to Onyx](docs/ONYX.md) and the [jury demo](docs/DEMO.md)
- [Gno MCP record](docs/MCP.md)

An independent hackathon project, not an official Gno.land product. Passes are keepsakes and perks,
not shares or investments.
