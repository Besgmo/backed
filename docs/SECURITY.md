# Security notes

A self-review of the realms, 7 December 2026. It is not an audit. Testnet only.

## What the code does to protect money and rights

- **Coins** are accepted only from a direct call by an account (`IsUserCall`), because `OriginSend` is
  only certain then. Functions that take no coins refuse a call that carries them.
- **Exact amounts:** `Back` requires exactly the tier price; the UI's idea of price, tier or caller is
  never trusted.
- **State before transfer:** withdraw, refund, claim and reclaim record the payment before sending.
- **Once only:** a campaign is withdrawn once, a pledge refunded once, a pass claims once per drop.
- **Rights:** only the creator or recipient withdraws, only the original backer refunds, only the
  current holder claims, only the creator opens or reclaims a drop, only the sponsor reclaims matching.
- **No back-dated changes:** there is no function that edits a campaign or a tier after publication.
- **No admin:** no owner key can move money, pause or change anything.
- **Funded in advance:** a drop pulls in its whole pool or does not open.
- **Text:** lengths are limited, control and bidirectional-override characters are refused, links must
  be plain `https`, user text is escaped in GnoWeb pages and in the pass SVG.

## Found in this review and fixed

| Finding | Fix |
|---|---|
| A campaign could name the Backed realm as its recipient; money paid out there could never leave | `CreateCampaign` refuses it (test added) |
| The members' wall accepted control characters and bare links | the line filter refuses both (test added) |

## Known limits, accepted for the hackathon

- A creator can back their own campaign from other addresses to reach a goal. That is true of
  all-or-nothing funding generally; the app shows how many addresses backed and who they are.
- The first sponsor takes a campaign's only matching slot, with as little as 1 GNOT, and the sponsor
  name is whatever they type. Nothing verifies it.
- A creator's drop token can have any symbol. The drop page on GnoWeb shows the token's registry key;
  check it, not the symbol. A token whose own issuer can burn balances could leave a pool short.
- A verified wallet is not a verified charity or company. All sample campaigns are invented.
- A campaign page counts every campaign its creator has made; a creator with very many would make
  their own page costly to read.
- Anyone can send passes to an address; the wallet view shows the latest 60.
- Realms cannot be upgraded after publication.
- Minimum campaign and claim windows are two minutes, so that a demo can finish. A real launch would
  raise them.
- Milestone voting (a P1 item) is not built.
