# Architecture

```
 browser (web/)  ──reads: vm/qeval──▶  r/<ns>/backed ◀── HasPass ── r/<ns>/backstage
      │                                  │    ▲
      └──signs: Adena──▶ transactions ───┘    └── grc20reg ── r/<ns>/tidetoken (test GRC20)
```

There is no server and no database. The app reads realm state from a Gno node and sends calls that
the user's wallet signs. Covers are bundled images or `https` links; the pass picture is drawn by the
realm.

## Realms

| Realm | What it is |
|---|---|
| `r/backed` | campaigns, tiers, passes (GRC721, `p/nt/grc721/v0`), refunds, reward drops, sponsor matching, JSON reads, GnoWeb pages |
| `r/backstage` | a separate realm that opens a members' wall to holders of the third tier and above, using only `backed.HasPass` |
| `r/tidetoken` | TIDE, a test GRC20 registered in `grc20reg`, with a one-time faucet, so that a drop can be shown end to end |

## Campaign states

```
                      deadline, raised + matched >= goal ──▶ funded ──▶ Withdraw (once)
 goal         live ──┤
                      deadline, short of the goal ─────────▶ failed ──▶ Refund (each backer), ReclaimMatch

 flexible,    live ── deadline ──▶ ended        (money was forwarded as it arrived)
 charity
```

Nothing runs on a timer. The state is computed from block time whenever it is read, and the first
transaction that depends on it (`Finalize`, `Withdraw`, `Refund`, `OpenDrop`, `ReclaimMatch`) records it.

## A contribution

`Back(campaign, tier)` must carry exactly the tier price in `ugnot`. In one transaction it records the
pledge, mints pass number *n* to the caller, applies matching and, for flexible and charity campaigns,
pays the recipient. The pledge keeps campaign, tier, edition, original backer, amount, block and
refund flag for good.

| Status of a pledge | When |
|---|---|
| `held` | goal campaign still open |
| `confirmed` | flexible or charity, or a funded goal campaign |
| `refundable` | goal campaign that failed |
| `refunded` | taken back; the pass stays as a record without rights |

Passes can be transferred. The refund belongs to the original backer; unclaimed drop rewards and
perks travel with the pass.

## Reward drops

`OpenDrop` is the creator's, after a goal is met (or at any time for a flexible campaign, never for
charity). It names a token from `grc20reg` and an amount per tier, and pulls the **whole pool** in
with an allowance before the drop exists. Eligible passes are the ones issued up to that moment.
`ClaimDrop` pays the current holder, once per pass, until the deadline; `ReclaimDrop` returns the
rest to the creator afterwards.

## Sponsor matching

One sponsor per campaign funds a budget in advance (`FundMatch`). Each later contribution is matched
one for one until it runs out. Unused budget returns after the deadline; if a goal campaign fails,
the matched part returns too.

## Money accounting

The realm keeps `held`: pledges of goal campaigns not yet withdrawn or refunded, plus matching budget
not yet paid out or returned. Tests assert that the realm's bank balance equals what `held` says.
Token pools are separate from raised money.

## Reading it without the app

GnoWeb renders `/`, `campaign/<id>`, `pass/<id>`, `drop/<id>` and `wallet/<address>`. The same data is
available as JSON through `StatsJSON`, `ListJSON`, `CampaignJSON`, `RecentJSON`, `WalletJSON` and
`DropJSON`; lists are capped.

For other realms:

```go
campaignID, tier, confirmed, holder := backed.PassInfo(passID)
ok := backed.HasPass(owner, campaignID, minTier)
```

## Web app

Vite, React and TypeScript, hash routing, no UI kit. The 3D passes are three.js, one shared renderer
copied into 2D canvases; shaders are built off the main thread. Signing has two paths: **Adena** for
any hosted build, and a **local test signer** that exists only in `vite dev` with
`BACKED_DEV_SIGNER=1`, answers only this computer and refuses any chain but the local one.
`npm run build:demo` makes a read-only preview from a recorded snapshot, where nothing can be signed.
