import assert from "node:assert/strict"
import { test } from "node:test"
import { deleteCampaign, renameCampaign, setCampaignPaused, addToCampaign, campaignState, campaignsHolding, featuredSectionShown, removeFromCampaigns, withNewCampaign } from "./special-deal.ts"

const campaign = (over = {}) => ({
  id: "c1", title: "Deals", enabled: true, startsAt: "2026-12-01T00:00:00Z", endsAt: "2027-01-01T00:00:00Z",
  packageIds: [1], fallbackEnabled: false, ...over,
})
const config = (campaigns = [campaign()], featured = true) => ({
  revision: 3, seasons: {}, sections: [{ id: "featured", enabled: featured }], campaigns,
})
const now = new Date("2026-12-25T10:00:00Z")

test("campaign state reflects its dates and switch", () => {
  assert.equal(campaignState(campaign(), now), "live")
  assert.equal(campaignState(campaign({ startsAt: "2027-02-01T00:00:00Z", endsAt: "2027-03-01T00:00:00Z" }), now), "scheduled")
  assert.equal(campaignState(campaign({ endsAt: "2026-12-24T00:00:00Z" }), now), "ended")
  assert.equal(campaignState(campaign({ enabled: false }), now), "paused")
})

test("adding puts the package in the chosen campaign once", () => {
  const added = addToCampaign(config(), "c1", 7)
  assert.deepEqual(added.campaigns[0].packageIds, [1, 7])
  assert.deepEqual(addToCampaign(added, "c1", 7).campaigns[0].packageIds, [1, 7])
  assert.ok(addToCampaign(config(), "missing", 7).error)
})

test("removing takes the package out, but never empties a campaign that has no fallback", () => {
  const two = config([campaign({ packageIds: [1, 7] })])
  assert.deepEqual(removeFromCampaigns(two, 7).campaigns[0].packageIds, [1])
  assert.match(removeFromCampaigns(config(), 1).error, /no packages/)
  assert.deepEqual(removeFromCampaigns(config([campaign({ fallbackEnabled: true })]), 1).campaigns[0].packageIds, [])
})

test("a new campaign starts enabled with the package in it", () => {
  const next = withNewCampaign(config([]), { id: "n", title: " Splash ", startsAt: "a", endsAt: "b", packageId: 9 })
  assert.deepEqual(next.campaigns[0], { id: "n", title: "Splash", enabled: true, startsAt: "a", endsAt: "b", packageIds: [9], fallbackEnabled: false })
})

test("finds holders and detects a hidden Deals section", () => {
  assert.equal(campaignsHolding(config(), 1).length, 1)
  assert.equal(campaignsHolding(config(), 2).length, 0)
  assert.equal(featuredSectionShown(config([], false)), false)
})

test("pausing switches a deal off for every package in it, and resuming switches it back on", () => {
  const paused = setCampaignPaused(config(), "c1", true)
  assert.equal(paused.campaigns[0].enabled, false)
  assert.equal(setCampaignPaused(paused, "c1", false).campaigns[0].enabled, true)
  assert.ok(setCampaignPaused(config(), "nope", true).error)
})

test("a deal can be renamed with a sensible name, and deleted without touching others", () => {
  assert.equal(renameCampaign(config(), "c1", "  Splash  ").campaigns[0].title, "Splash")
  assert.ok(renameCampaign(config(), "c1", "   ").error)
  assert.ok(renameCampaign(config(), "c1", "x".repeat(121)).error)
  const two = config([campaign(), campaign({ id: "c2", title: "Other" })])
  assert.deepEqual(deleteCampaign(two, "c1").campaigns.map((item) => item.id), ["c2"])
  assert.ok(deleteCampaign(two, "zzz").error)
})
