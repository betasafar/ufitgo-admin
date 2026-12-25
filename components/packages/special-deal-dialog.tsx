"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { Modal, ProblemMessage, buttonClass } from "@/components/treasury/bank-routing/modal"
import { homeContentRequest, validateHomeContent, type HomeContent } from "@/lib/home-content"
import {
  addToCampaign, campaignState, deleteCampaign, renameCampaign, setCampaignPaused, campaignsHolding, endOfDay, featuredSectionShown, removeFromCampaigns, withNewCampaign,
  type CampaignState,
} from "@/lib/special-deal"

const NEW = "__new__"
const stateLabel: Record<CampaignState, string> = { live: "Live now", scheduled: "Scheduled", ended: "Ended", paused: "Paused" }
const displayDate = (iso: string) => new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })

export function SpecialDealDialog({ packageId, packageTitle, onClose, onDone }: {
  packageId: number
  packageTitle: string
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [config, setConfig] = useState<HomeContent | null>(null)
  const [choice, setChoice] = useState("")
  const [title, setTitle] = useState("")
  const [endDay, setEndDay] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [names, setNames] = useState<Record<string, string>>({})

  useEffect(() => {
    homeContentRequest<HomeContent>("")
      .then((loaded) => {
        setConfig(loaded)
        const open = loaded.campaigns.filter((item) => campaignState(item) !== "ended")
        setChoice((open.find((item) => campaignState(item) === "live") ?? open[0])?.id ?? NEW)
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Unable to load Home content"))
  }, [])

  const holders = config ? campaignsHolding(config, packageId) : []

  async function save(next: HomeContent | { error: string }, message: string) {
    if ("error" in next) { setError(next.error); return }
    const problem = validateHomeContent(next)
    if (problem) { setError(problem); return }
    setBusy(true)
    setError("")
    try {
      await homeContentRequest<HomeContent>("", { method: "PUT", body: JSON.stringify(next) })
      onDone(message)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save")
    } finally {
      setBusy(false)
    }
  }

  function add() {
    if (!config) return
    if (choice === NEW) {
      if (!title.trim() || !endDay) { setError("Enter a name and the day the deal ends."); return }
      const startsAt = new Date().toISOString()
      const endsAt = endOfDay(endDay)
      if (Date.parse(endsAt) <= Date.parse(startsAt)) { setError("Choose an end day in the future."); return }
      void save(withNewCampaign(config, { id: crypto.randomUUID(), title, startsAt, endsAt, packageId }), `${packageTitle} is now a special deal.`)
      return
    }
    void save(addToCampaign(config, choice, packageId), `${packageTitle} added to the deal.`)
  }

  const open = config?.campaigns.filter((item) => campaignState(item) !== "ended") ?? []

  return (
    <Modal
      title="Special deal"
      subtitle={packageTitle}
      onClose={onClose}
      busy={busy}
      footer={<>
        <button type="button" className={buttonClass.secondary} disabled={busy} onClick={onClose}>Close</button>
        {config && holders.length === 0 && (
          <button type="button" className={buttonClass.primary} disabled={busy} onClick={add}>
            {busy && <Loader2 className="size-4 animate-spin" />} Make this a special deal
          </button>
        )}
        {config && holders.length > 0 && (
          <button type="button" className={buttonClass.danger} disabled={busy} onClick={() => void save(removeFromCampaigns(config, packageId), `${packageTitle} removed from the deal.`)}>
            {busy && <Loader2 className="size-4 animate-spin" />} Remove from deals
          </button>
        )}
      </>}
    >
      {!config && !error && <p className="flex items-center gap-2 text-sm text-[#52605a]"><Loader2 className="size-4 animate-spin" /> Loading…</p>}
      {config && !featuredSectionShown(config) && (
        <p className="rounded-lg border-l-4 border-[#b06a00] bg-[#fff7df] px-3 py-2 text-sm text-[#5f4100]">
          The Deals section is switched off on the app Home. Turn on &ldquo;featured&rdquo; in Home content for deals to be visible.
        </p>
      )}
      {config && holders.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-bold text-[#35443e]">This package is in:</p>
          {holders.map((campaign) => {
            const state = campaignState(campaign)
            return (
              <div key={campaign.id} className="space-y-2 rounded-lg bg-[#eaf9f3] px-3 py-3 text-sm text-[#0c6b50]">
                <p><strong>{campaign.title}</strong> · {stateLabel[state]} · ends {displayDate(campaign.endsAt)} · {campaign.packageIds.length} package{campaign.packageIds.length === 1 ? "" : "s"}</p>
                {state !== "ended" && (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busy}
                      className={buttonClass.secondary}
                      onClick={() => void save(
                        setCampaignPaused(config, campaign.id, state !== "paused"),
                        state === "paused" ? `"${campaign.title}" is live again.` : `"${campaign.title}" is paused and hidden from the app.`,
                      )}
                    >
                      {state === "paused" ? "Resume deal" : "Pause deal"}
                    </button>
                    <span className="text-xs">{state === "paused" ? "Switches it back on." : "Hides it from the app for all its packages. Resume any time."}</span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      {config && holders.length === 0 && (
        <div className="space-y-3">
          <p className="text-sm leading-6 text-[#52605a]">A special deal appears in the Deals section at the top of the app Home until the deal ends.</p>
          <label className="block text-sm font-bold text-[#35443e]">Add to
            <select value={choice} onChange={(event) => setChoice(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal">
              {open.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.title} · {stateLabel[campaignState(campaign)]} · ends {displayDate(campaign.endsAt)}</option>)}
              <option value={NEW}>A new deal…</option>
            </select>
          </label>
          {choice === NEW && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-bold text-[#35443e]">Deal name (shown as the section title)
                <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. 2027 Umrah Pre-Booking" className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" />
              </label>
              <label className="block text-sm font-bold text-[#35443e]">Ends on
                <input type="date" value={endDay} onChange={(event) => setEndDay(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" />
              </label>
            </div>
          )}
        </div>
      )}
      {config && config.campaigns.length > 0 && (
        <details className="rounded-lg border border-[#e5ede8] px-3 py-2">
          <summary className="cursor-pointer text-sm font-bold text-[#35443e]">Manage all deals ({config.campaigns.length})</summary>
          <div className="mt-3 space-y-3">
            {config.campaigns.map((campaign) => {
              const state = campaignState(campaign)
              const name = names[campaign.id] ?? campaign.title
              return (
                <div key={campaign.id} className="space-y-2 rounded-lg bg-[#f8faf9] p-3">
                  <p className="text-xs text-[#52605a]">{stateLabel[state]} · ends {displayDate(campaign.endsAt)} · {campaign.packageIds.length} package{campaign.packageIds.length === 1 ? "" : "s"}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input value={name} onChange={(event) => setNames((current) => ({ ...current, [campaign.id]: event.target.value }))} className="h-10 min-w-0 flex-1 rounded-lg border border-[#d3dad7] bg-white px-3 text-sm outline-none focus:border-[#0d7d5f]" aria-label="Deal name" />
                    <button type="button" className={buttonClass.secondary} disabled={busy || name.trim() === campaign.title} onClick={() => void save(renameCampaign(config, campaign.id, name), "Deal renamed.")}>Rename</button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {state !== "ended" && (
                      <button type="button" className={buttonClass.secondary} disabled={busy} onClick={() => void save(setCampaignPaused(config, campaign.id, state !== "paused"), state === "paused" ? `"${campaign.title}" is live again.` : `"${campaign.title}" is paused.`)}>
                        {state === "paused" ? "Resume" : "Pause"}
                      </button>
                    )}
                    <button type="button" className={buttonClass.danger} disabled={busy} onClick={() => {
                      if (window.confirm(`Delete "${campaign.title}"? Its ${campaign.packageIds.length} package(s) stay as they are but leave the deal.`)) void save(deleteCampaign(config, campaign.id), `"${campaign.title}" deleted.`)
                    }}>Delete deal</button>
                  </div>
                </div>
              )
            })}
          </div>
        </details>
      )}
      <ProblemMessage text={error} />
    </Modal>
  )
}
