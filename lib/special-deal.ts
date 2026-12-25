import type { Campaign, HomeContent } from "./home-content"

export type CampaignState = "live" | "scheduled" | "ended" | "paused"

export function campaignState(campaign: Campaign, now: Date = new Date()): CampaignState {
  const time = now.getTime()
  if (Date.parse(campaign.endsAt) <= time) return "ended"
  if (!campaign.enabled) return "paused"
  return Date.parse(campaign.startsAt) <= time ? "live" : "scheduled"
}

export const campaignsHolding = (config: HomeContent, packageId: number) =>
  config.campaigns.filter((campaign) => campaign.packageIds.includes(packageId))

export const featuredSectionShown = (config: HomeContent) =>
  config.sections.some((section) => section.id === "featured" && section.enabled)

export function addToCampaign(config: HomeContent, campaignId: string, packageId: number): HomeContent | { error: string } {
  const campaign = config.campaigns.find((item) => item.id === campaignId)
  if (!campaign) return { error: "That campaign no longer exists. Reload and try again." }
  if (campaign.packageIds.includes(packageId)) return config
  if (campaign.packageIds.length >= 100) return { error: "A campaign can hold at most 100 packages." }
  return { ...config, campaigns: config.campaigns.map((item) => item.id === campaignId ? { ...item, packageIds: [...item.packageIds, packageId] } : item) }
}

export function removeFromCampaigns(config: HomeContent, packageId: number): HomeContent | { error: string } {
  const emptied = config.campaigns.find((item) => item.packageIds.includes(packageId)
    && item.packageIds.length === 1 && !item.fallbackEnabled)
  if (emptied) {
    return { error: `"${emptied.title}" would be left with no packages. Remove or edit that campaign in Home content instead.` }
  }
  return { ...config, campaigns: config.campaigns.map((item) => ({ ...item, packageIds: item.packageIds.filter((id) => id !== packageId) })) }
}

export function withNewCampaign(config: HomeContent, input: { id: string; title: string; startsAt: string; endsAt: string; packageId: number }): HomeContent {
  const campaign: Campaign = {
    id: input.id,
    title: input.title.trim(),
    enabled: true,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    packageIds: [input.packageId],
    fallbackEnabled: false,
  }
  return { ...config, campaigns: [...config.campaigns, campaign] }
}

export function setCampaignPaused(config: HomeContent, campaignId: string, paused: boolean): HomeContent | { error: string } {
  if (!config.campaigns.some((item) => item.id === campaignId)) return { error: "That deal no longer exists. Reload and try again." }
  return { ...config, campaigns: config.campaigns.map((item) => item.id === campaignId ? { ...item, enabled: !paused } : item) }
}

export function renameCampaign(config: HomeContent, campaignId: string, title: string): HomeContent | { error: string } {
  const clean = title.trim()
  if (!clean) return { error: "Enter a name for the deal." }
  if (clean.length > 120) return { error: "Use 120 characters or fewer." }
  if (!config.campaigns.some((item) => item.id === campaignId)) return { error: "That deal no longer exists. Reload and try again." }
  return { ...config, campaigns: config.campaigns.map((item) => item.id === campaignId ? { ...item, title: clean } : item) }
}

export function deleteCampaign(config: HomeContent, campaignId: string): HomeContent | { error: string } {
  if (!config.campaigns.some((item) => item.id === campaignId)) return { error: "That deal no longer exists. Reload and try again." }
  return { ...config, campaigns: config.campaigns.filter((item) => item.id !== campaignId) }
}

// A deal ends at the close of the chosen day, local time.
export function endOfDay(day: string): string {
  return day ? new Date(`${day}T23:59:00`).toISOString() : ""
}
