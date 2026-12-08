# Publishing to the Onyx testnet

**Published on 8 December 2026.** The three realms are on Onyx under a test account's address. One campaign has
been created there through the app, signed in Adena; no pledge or claim has been made yet.

| Realm | Path | Block | Transaction |
|---|---|---|---|
| backed | [`gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/backed`](https://onyx.testnets.gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/backed) | 1713509 | `j+VKEkKhHryJuePwfCty9DdkdA+23G/ka0zKzEBBKOY=` |
| tidetoken | [`gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/tidetoken`](https://onyx.testnets.gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/tidetoken) | 1713510 | `FCcuNrAqYZq5JkTJ/VTFsfoY67EnUu6QXlq88mA9UuM=` |
| backstage | [`gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/backstage`](https://onyx.testnets.gno.land/r/g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx/backstage) | 1713511 | `oizSd0MAyiEejZNmWqka4V4q95UdxkI3hH+EFvZPkhM=` |

**The publishing account** is `g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx`, a `gnokey` key made for this hackathon: test funds only, kept outside this
repository. The realms give the publisher no special rights.

| | |
|---|---|
| Chain ID | `onyx-1` |
| RPC | `https://rpc.onyx.testnets.gno.land:443` |
| GnoWeb | `https://onyx.testnets.gno.land` |
| Faucet | `https://faucet.gno.land/` |

Check what is there (the public node can answer late for a minute after publishing):

```bash
node scripts/onyx.mjs status g1kkhdtmwq825czwwhw34f5ws3h69qhv42rfj2cx
```

## How to publish again (another account or a new version)

1. Create a **new test account** in `gnokey` (or Adena). Never reuse a key that holds real funds.
2. Get test GNOT from the faucet. On the local chain, publishing the three realms cost about
   **14 GNOT** (gas and storage deposit); a demo needs a few more.
3. Print the packages and commands, then run them yourself:

   ```bash
   node scripts/onyx.mjs plan <your g1 address>
   ```

4. Check: `node scripts/onyx.mjs status <your g1 address>`, then open the realm in GnoWeb.
5. The app points at the deployment above by default (`web/src/config.ts`). For another one, build with
   `VITE_REALM_PATH=gno.land/r/<your address>/backed` in `web/.env.production.local`. Then connect Adena on Onyx.
6. Follow [DEMO.md](DEMO.md) and record the transaction hashes in the table at its end.

## Not verified yet

- The Adena path end to end. Connecting and creating a campaign work with the extension; pledge, payout, drop,
  claim and refund have not been signed with it yet.
- Whether Adena shows the pass in its collection view. Do not claim it until it has been seen.
