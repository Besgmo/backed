# Demo for the jury

Three test accounts: **creator**, **first backer**, **second backer**. Prices are small so that a
faucet grant is enough. The form's shortest duration is ten minutes ("10 minutes (test)"), so publish
both goal campaigns first and let them run together.

| # | Who | In the app | Shows |
|---|---|---|---|
| 1 | creator | Start a campaign: all or nothing, goal 5 GNOT, ten minutes, four tiers at 1, 2, 3 and 4 GNOT | terms fixed on chain |
| 2 | creator | a second one: goal 100 GNOT, ten minutes | |
| 3 | first backer | take the third tier of the first campaign | pass No. 1, minted in the same transaction |
| 4 | second backer | take the second tier, and one pass of the second campaign | a different pass; open them in GnoWeb |
| 5 | anyone | a charity campaign: give any amount | goes straight to the recipient; no token rewards |
| 6 | creator | after the ten minutes: close the first campaign, pay out | funded, paid once |
| 7 | creator | Studio: get test TIDE, open a reward drop | pool pulled in before the drop exists |
| 8 | first backer | Claim center: claim | the pass is punched; the same pass cannot claim again |
| 9 | first backer | sign the members' wall on the campaign | a second realm reads the pass |
| 10 | second backer | Claim center: take back the second campaign's pledge | refund by a signed call |
| 11 | anyone | GnoWeb: `/r/<ns>/backed`, `:campaign/1`, `:pass/1`, `:drop/1` | all of it without the app |

Rehearse it locally first: `node scripts/e2e.mjs` runs the same money cycle and the refusals.

## Record of the public run

Fill this only with what really happened.

| Step | Transaction hash | Block |
|---|---|---|
| publish backed | `j+VKEkKhHryJuePwfCty9DdkdA+23G/ka0zKzEBBKOY=` | 1713509 |
| publish tidetoken | `FCcuNrAqYZq5JkTJ/VTFsfoY67EnUu6QXlq88mA9UuM=` | 1713510 |
| publish backstage | `oizSd0MAyiEejZNmWqka4V4q95UdxkI3hH+EFvZPkhM=` | 1713511 |
| CreateCampaign | `9ZRVd6N7IPViXTcur3YZF8sJpWHwaJ0u/AFDZpF8imc=` | 1713907 |
| Back (first) | | |
| Back (second) | | |
| Withdraw | | |
| OpenDrop | | |
| ClaimDrop | | |
| Refund | | |
| Donate | | |
