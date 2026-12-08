package backed

import (
	"chain"
	"chain/banker"
	"chain/runtime"
	"strings"
	"testing"
	"time"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
	"gno.land/r/backed/tidetoken"
)

const g int64 = 1_000_000 // one GNOT in ugnot

var realmAddr = chain.PackageAddress("gno.land/r/backed/backed")

const fourTiers = "Supporter|10000000|0|Your name on the wall\n" +
	"Backer|20000000|0|Early access\n" +
	"Patron|30000000|2|Workshop invite\n" +
	"Founder|40000000|1|Founding supporter"

func addr(tag string) address { return testutils.TestAddress(tag) }

func who(a address) runtime.Realm {
	testing.SetOriginSend(nil)
	return testing.NewUserRealm(a)
}

// paying makes the next call carry coins, put where the bank would put them.
func paying(amount int64) {
	coins := chain.Coins{{Denom: Denom, Amount: amount}}
	testing.SetOriginSend(coins)
	testing.IssueCoins(realmAddr, coins)
}

func balance(a address) int64 { return banker.NewReadonlyBanker().GetCoin(a, Denom) }

func later(seconds int64) { testing.SkipHeights(seconds/5 + 1) }

func newCampaign(cur realm, creator address, model, category string, goal int64, recipient address) uint64 {
	testing.SetRealm(who(creator))
	return CreateCampaign(cross(cur), "Tidewatch", "Flood sensors for river towns", "We build open sensors.",
		category, model, goal, time.Now().Unix()+600, recipient.String(), "https://example.org", "", "tidewatch", fourTiers)
}

func back(cur realm, backer address, campaignID uint64, tierIndex int) uint64 {
	testing.SetRealm(who(backer))
	paying(int64(tierIndex+1) * 10 * g)
	id := Back(cross(cur), campaignID, tierIndex)
	testing.SetOriginSend(nil)
	return id
}

func TestCreateRules(cur realm, t *testing.T) {
	creator := addr("rules")
	soon := time.Now().Unix() + 600
	try := func(category, model string, goal, deadline int64, website, tiers string) func() {
		return func() {
			CreateCampaign(cross(cur), "T", "S", "Story", category, model, goal, deadline, "", website, "", "", tiers)
		}
	}
	testing.SetRealm(who(creator))
	uassert.AbortsWithMessage(t, cur, "list tiers from the cheapest to the most expensive",
		try("web3", ModelGoal, 100*g, soon, "", "A|20000000|0|x\nB|10000000|0|y"))
	testing.SetRealm(who(creator))
	uassert.AbortsWithMessage(t, cur, "a campaign has one to four tiers",
		try("web3", ModelGoal, 100*g, soon, "", ""))
	testing.SetRealm(who(creator))
	uassert.AbortsWithMessage(t, cur, "charity campaigns use the charity category and the charity model",
		try("web3", ModelCharity, 100*g, soon, "", "A|10000000|0|x"))
	testing.SetRealm(who(creator))
	uassert.AbortsWithMessage(t, cur, "deadline must be between 2 minutes and 180 days from now",
		try("web3", ModelGoal, 100*g, time.Now().Unix()+10, "", "A|10000000|0|x"))
	testing.SetRealm(who(creator))
	uassert.AbortsWithMessage(t, cur, "website must be a plain https link",
		try("web3", ModelGoal, 100*g, soon, "javascript:alert(1)", "A|10000000|0|x"))
	testing.SetRealm(who(creator))
	uassert.AbortsWithMessage(t, cur, "the recipient cannot be Backed itself", func() {
		CreateCampaign(cross(cur), "T", "S", "Story", "web3", ModelGoal, 100*g, soon, realmAddr.String(), "", "", "", "A|10000000|0|x")
	})
}

func TestBackMintsTheRightPass(cur realm, t *testing.T) {
	creator, a, b := addr("mint-c"), addr("mint-a"), addr("mint-b")
	h0 := held
	id := newCampaign(cur, creator, ModelGoal, "opensource", 100*g, creator)

	p1 := back(cur, a, id, 0)
	p2 := back(cur, b, id, 3)
	uassert.Equal(t, a, OwnerOf(p1))
	uassert.Equal(t, b, OwnerOf(p2))
	campaignID, tierIndex, confirmed, holder := PassInfo(p2)
	uassert.Equal(t, id, campaignID)
	uassert.Equal(t, 3, tierIndex)
	uassert.False(t, confirmed, "held money is not confirmed")
	uassert.Equal(t, b, holder)
	uassert.Equal(t, 1, mustPledge(p2).edition)
	uassert.Equal(t, 40*g, mustPledge(p2).amount)
	uassert.Equal(t, 50*g, mustCampaign(id).raised)
	uassert.Equal(t, 2, mustCampaign(id).backers.Size())
	uassert.Equal(t, held-h0, balance(realmAddr))

	testing.SetRealm(who(a))
	paying(9 * g)
	uassert.AbortsWithMessage(t, cur, "attach exactly the tier price in ugnot", func() { Back(cross(cur), id, 0) })
	testing.SetRealm(who(a))
	paying(40 * g)
	uassert.AbortsWithMessage(t, cur, "this tier is sold out", func() { Back(cross(cur), id, 3) })

	later(700)
	testing.SetRealm(who(a))
	paying(10 * g)
	uassert.AbortsWithMessage(t, cur, "this campaign is closed", func() { Back(cross(cur), id, 0) })
}

func TestGoalReachedPaysTheRecipientOnce(cur realm, t *testing.T) {
	creator, recipient, a, b := addr("win-c"), addr("win-r"), addr("win-a"), addr("win-b")
	h0 := held
	id := newCampaign(cur, creator, ModelGoal, "games", 60*g, recipient)
	p1 := back(cur, a, id, 2)
	back(cur, b, id, 3)

	testing.SetRealm(who(creator))
	uassert.AbortsWithMessage(t, cur, "the deadline has not passed", func() { Finalize(cross(cur), id) })
	later(700)
	uassert.Equal(t, "confirmed", mustPledge(p1).status(mustCampaign(id)), "state is known before finalize")
	testing.SetRealm(who(a))
	uassert.Equal(t, StatusFunded, Finalize(cross(cur), id))

	testing.SetRealm(who(a))
	uassert.AbortsWithMessage(t, cur, "only the creator or the recipient can withdraw", func() { Withdraw(cross(cur), id) })
	testing.SetRealm(who(creator))
	uassert.Equal(t, 70*g, Withdraw(cross(cur), id))
	uassert.Equal(t, 70*g, balance(recipient))
	testing.SetRealm(who(recipient))
	uassert.AbortsWithMessage(t, cur, "already withdrawn", func() { Withdraw(cross(cur), id) })
	testing.SetRealm(who(a))
	uassert.AbortsWithMessage(t, cur, "refunds open only when a goal campaign fails", func() { Refund(cross(cur), p1) })
	uassert.Equal(t, h0, held)
	uassert.Equal(t, int64(0), balance(realmAddr))
}

func TestGoalMissedRefundsTheOriginalBacker(cur realm, t *testing.T) {
	creator, a, b := addr("miss-c"), addr("miss-a"), addr("miss-b")
	h0 := held
	id := newCampaign(cur, creator, ModelGoal, "creative", 1000*g, creator)
	p1 := back(cur, a, id, 1)
	back(cur, b, id, 0)

	testing.SetRealm(who(b))
	uassert.AbortsContains(t, cur, "", func() { TransferPass(cross(cur), creator, p1) }) // not yours to move
	uassert.Equal(t, a, OwnerOf(p1))
	testing.SetRealm(who(a))
	TransferPass(cross(cur), b, p1) // the pass moves, the refund right does not
	later(700)

	testing.SetRealm(who(creator))
	uassert.AbortsWithMessage(t, cur, "nothing to withdraw: the campaign has not reached its goal", func() { Withdraw(cross(cur), id) })
	testing.SetRealm(who(b))
	uassert.AbortsWithMessage(t, cur, "only the original backer can take this refund", func() { Refund(cross(cur), p1) })
	testing.SetRealm(who(a))
	uassert.Equal(t, 20*g, Refund(cross(cur), p1))
	uassert.Equal(t, 20*g, balance(a))
	testing.SetRealm(who(a))
	uassert.AbortsWithMessage(t, cur, "already refunded", func() { Refund(cross(cur), p1) })
	uassert.Equal(t, "refunded", mustPledge(p1).status(mustCampaign(id)))
	uassert.True(t, strings.Contains(PassSVG(p1), "REFUNDED"))
	uassert.False(t, HasPass(b, id, 0), "a refunded or unpaid pass opens nothing")
	uassert.Equal(t, held-h0, balance(realmAddr))
	uassert.Equal(t, 10*g, held-h0)
}

func TestFlexibleForwardsAtOnce(cur realm, t *testing.T) {
	creator, recipient, a := addr("flex-c"), addr("flex-r"), addr("flex-a")
	h0 := held
	id := newCampaign(cur, creator, ModelFlexible, "startup", 100*g, recipient)
	p := back(cur, a, id, 1)
	uassert.Equal(t, 20*g, balance(recipient))
	uassert.Equal(t, h0, held)
	uassert.True(t, HasPass(a, id, 1))
	uassert.False(t, HasPass(a, id, 2))

	testing.SetRealm(who(a))
	paying(3 * g)
	Donate(cross(cur), id, "good luck")
	testing.SetOriginSend(nil)
	uassert.Equal(t, 23*g, balance(recipient))
	uassert.Equal(t, int64(0), balance(realmAddr))

	later(700)
	testing.SetRealm(who(a))
	uassert.AbortsWithMessage(t, cur, "refunds open only when a goal campaign fails", func() { Refund(cross(cur), p) })
}

func TestCharityHasNoTokenRewards(cur realm, t *testing.T) {
	creator, a := addr("char-c"), addr("char-a")
	id := newCampaign(cur, creator, ModelCharity, "charity", 100*g, creator)
	back(cur, a, id, 0)
	testing.SetRealm(who(a))
	paying(g / 2)
	Donate(cross(cur), id, "")
	testing.SetOriginSend(nil)
	uassert.Equal(t, 10*g+g/2, balance(creator))
	testing.SetRealm(who(creator))
	uassert.AbortsWithMessage(t, cur, "charity campaigns have no token rewards", func() {
		OpenDrop(cross(cur), id, "Drop", tidetoken.Key, "1,1,1,1", 600)
	})
}

func TestDropClaimsOncePerPass(cur realm, t *testing.T) {
	creator, a, b, c := addr("drop-c"), addr("drop-a"), addr("drop-b"), addr("drop-x")
	id := newCampaign(cur, creator, ModelGoal, "opensource", 60*g, creator)
	low := back(cur, a, id, 0)
	patron := back(cur, a, id, 2)
	founder := back(cur, b, id, 3)

	testing.SetRealm(who(creator))
	uassert.AbortsWithMessage(t, cur, "a goal campaign must be funded before a drop opens", func() {
		OpenDrop(cross(cur), id, "Launch", tidetoken.Key, "0,500,2000,5000", 600)
	})
	later(700)

	testing.SetRealm(who(creator))
	tidetoken.Faucet(cross(cur))
	tidetoken.Approve(cross(cur), realmAddr, 7000)
	d := OpenDrop(cross(cur), id, "Launch", tidetoken.Key, "0,500,2000,5000", 600)
	uassert.Equal(t, int64(7000), mustDrop(d).pool)
	uassert.Equal(t, 2, mustDrop(d).eligible)
	uassert.Equal(t, int64(7000), tidetoken.BalanceOf(realmAddr))

	testing.SetRealm(who(a))
	uassert.AbortsWithMessage(t, cur, "this tier is not part of the drop", func() { ClaimDrop(cross(cur), d, low) })
	testing.SetRealm(who(c))
	uassert.AbortsWithMessage(t, cur, "only the current holder of the pass can claim", func() { ClaimDrop(cross(cur), d, patron) })

	testing.SetRealm(who(a))
	uassert.Equal(t, int64(2000), ClaimDrop(cross(cur), d, patron))
	uassert.Equal(t, int64(2000), tidetoken.BalanceOf(a))
	testing.SetRealm(who(a))
	uassert.AbortsWithMessage(t, cur, "this pass has already claimed", func() { ClaimDrop(cross(cur), d, patron) })
	testing.SetRealm(who(a))
	TransferPass(cross(cur), c, patron)
	testing.SetRealm(who(c))
	uassert.AbortsWithMessage(t, cur, "this pass has already claimed", func() { ClaimDrop(cross(cur), d, patron) })

	testing.SetRealm(who(b))
	TransferPass(cross(cur), c, founder) // an unused right travels with the pass
	testing.SetRealm(who(b))
	uassert.AbortsWithMessage(t, cur, "only the current holder of the pass can claim", func() { ClaimDrop(cross(cur), d, founder) })
	uassert.Equal(t, b, mustPledge(founder).backer, "the original backer stays in the record")

	testing.SetRealm(who(creator))
	uassert.AbortsWithMessage(t, cur, "passes can still claim", func() { ReclaimDrop(cross(cur), d) })
	later(700)
	testing.SetRealm(who(c))
	uassert.AbortsWithMessage(t, cur, "the claim window is closed", func() { ClaimDrop(cross(cur), d, founder) })
	before := tidetoken.BalanceOf(creator)
	testing.SetRealm(who(creator))
	uassert.Equal(t, int64(5000), ReclaimDrop(cross(cur), d))
	uassert.Equal(t, before+5000, tidetoken.BalanceOf(creator))
	uassert.Equal(t, int64(0), tidetoken.BalanceOf(realmAddr))
}

func TestDropSnapshotExcludesLaterPasses(cur realm, t *testing.T) {
	creator, a, b := addr("snap-c"), addr("snap-a"), addr("snap-b")
	id := newCampaign(cur, creator, ModelFlexible, "web3", 100*g, creator)
	early := back(cur, a, id, 0)
	testing.SetRealm(who(creator))
	tidetoken.Faucet(cross(cur))
	tidetoken.Approve(cross(cur), realmAddr, 100)
	d := OpenDrop(cross(cur), id, "Early", tidetoken.Key, "100,200,300,400", 600)
	late := back(cur, b, id, 0)
	testing.SetRealm(who(b))
	uassert.AbortsWithMessage(t, cur, "this pass was issued after the drop opened", func() { ClaimDrop(cross(cur), d, late) })
	testing.SetRealm(who(a))
	uassert.Equal(t, int64(100), ClaimDrop(cross(cur), d, early))
}

func TestDropNeedsAFundedPool(cur realm, t *testing.T) {
	creator, a := addr("poor-c"), addr("poor-a")
	id := newCampaign(cur, creator, ModelFlexible, "web3", 100*g, creator)
	back(cur, a, id, 0)
	testing.SetRealm(who(creator))
	uassert.AbortsContains(t, cur, "insufficient balance", func() {
		OpenDrop(cross(cur), id, "Empty", tidetoken.Key, "100,0,0,0", 600)
	})
	testing.SetRealm(who(creator))
	tidetoken.Faucet(cross(cur)) // holding the tokens is not enough: the realm needs an allowance
	testing.SetRealm(who(creator))
	uassert.AbortsContains(t, cur, "insufficient allowance", func() {
		OpenDrop(cross(cur), id, "Empty", tidetoken.Key, "100,0,0,0", 600)
	})
}

func TestMatchingAddsOneForOne(cur realm, t *testing.T) {
	creator, sponsor, a, b := addr("match-c"), addr("match-s"), addr("match-a"), addr("match-b")
	h0 := held
	id := newCampaign(cur, creator, ModelGoal, "community", 55*g, creator)
	testing.SetRealm(who(sponsor))
	paying(25 * g)
	FundMatch(cross(cur), id, "River Trust")
	testing.SetOriginSend(nil)
	back(cur, a, id, 1) // 20, matched with 20
	back(cur, b, id, 0) // 10, matched with the last 5
	c := mustCampaign(id)
	uassert.Equal(t, 30*g, c.raised)
	uassert.Equal(t, 25*g, c.matched)
	uassert.Equal(t, held-h0, balance(realmAddr))
	later(700)
	uassert.Equal(t, StatusFunded, c.state())
	testing.SetRealm(who(creator))
	uassert.Equal(t, 55*g, Withdraw(cross(cur), id))
	testing.SetRealm(who(sponsor))
	uassert.AbortsWithMessage(t, cur, "nothing left to reclaim", func() { ReclaimMatch(cross(cur), id) })
	uassert.Equal(t, h0, held)
}

func TestMatchingReturnsOnFailure(cur realm, t *testing.T) {
	creator, sponsor, a := addr("back-c"), addr("back-s"), addr("back-a")
	h0 := held
	id := newCampaign(cur, creator, ModelGoal, "community", 500*g, creator)
	testing.SetRealm(who(sponsor))
	paying(30 * g)
	FundMatch(cross(cur), id, "River Trust")
	testing.SetOriginSend(nil)
	p := back(cur, a, id, 0)
	later(700)
	testing.SetRealm(who(sponsor))
	uassert.Equal(t, 30*g, ReclaimMatch(cross(cur), id))
	testing.SetRealm(who(a))
	uassert.Equal(t, 10*g, Refund(cross(cur), p))
	uassert.Equal(t, h0, held)
	uassert.Equal(t, int64(0), balance(realmAddr))
}

func TestReadsAndPages(cur realm, t *testing.T) {
	creator, a := addr("read-c"), addr("read-a")
	id := newCampaign(cur, creator, ModelFlexible, "creative", 100*g, creator)
	testing.SetRealm(who(creator))
	PostUpdate(cross(cur), id, "Prototype", "The first sensor is in the water.\n\n[click](javascript:x) <gno-form>")
	p := back(cur, a, id, 2)

	list := ListJSON(0, 5)
	uassert.True(t, strings.Contains(list, `"title":"Tidewatch"`))
	one := CampaignJSON(id)
	uassert.True(t, strings.Contains(one, `"updates":[{"title":"Prototype"`))
	uassert.True(t, strings.Contains(WalletJSON(a), `"status":"confirmed"`))
	uassert.True(t, strings.Contains(RecentJSON(3), `"tierName":"Patron"`))
	uassert.True(t, strings.Contains(StatsJSON(), `"campaigns":`))
	uassert.True(t, strings.HasPrefix(TokenURI(p), "data:application/json;base64,"))
	uassert.True(t, strings.HasPrefix(PassSVG(p), "<svg "))

	page := Render("campaign/" + num(id))
	uassert.False(t, strings.Contains(page, "<gno-form>"), "user markup must stay text")
	uassert.False(t, strings.Contains(page, "[click]("), "user links must stay text")
	uassert.True(t, strings.Contains(Render(""), "Tidewatch"))
	uassert.True(t, strings.Contains(Render("pass/"+num(p)), "data:image/svg+xml;base64,"))
	uassert.True(t, strings.Contains(Render("wallet/"+a.String()), "Pass "+num(p)))
}
