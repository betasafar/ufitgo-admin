"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Info, Loader2, Plus, Trash2, X } from "lucide-react"

type TableKey = "hajj" | "umrah" | "standard"
export type Band = { minDaysBefore: number; refundPercent: number }
type Version = {
  id: string
  version: number | null
  status: "draft" | "published" | "retired"
  bands: Record<TableKey, Band[]>
  customerSummary: string
  fullText: string
  operatorText: string
  createdBy: string
  updatedBy: string
  publishedBy: string | null
  publishedAt: string | null
  publishReason: string | null
}

const TABLES: Array<{ key: TableKey; label: string }> = [
  { key: "hajj", label: "Hajj" },
  { key: "umrah", label: "Umrah" },
  { key: "standard", label: "Standard (tours and others)" },
]

export function bandLabels(bands: Band[]) {
  const ordered = [...bands].sort((a, b) => b.minDaysBefore - a.minDaysBefore)
  return ordered.map((band, index) => {
    const upper = index === 0 ? null : ordered[index - 1].minDaysBefore - 1
    const days = upper === null ? `${band.minDaysBefore}+ days` : upper === band.minDaysBefore ? `${band.minDaysBefore} days` : `${band.minDaysBefore}–${upper} days`
    return { days, refund: band.refundPercent === 0 ? "No refund" : `${band.refundPercent}% refund`, band }
  })
}

function PolicyTable({ title, bands }: { title: string; bands: Band[] }) {
  return (
    <div className="rounded-xl border border-[#e5ebe8] p-4">
      <p className="text-sm font-bold text-[#17201c]">{title}</p>
      <dl className="mt-2 divide-y divide-[#edf1ef] text-sm">
        {bandLabels(bands).map((row) => (
          <div key={row.days} className="flex justify-between py-1.5">
            <dt className="text-[#49615b]">{row.days} before</dt>
            <dd className="font-bold text-[#17201c]">{row.refund}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`/api/admin/cancellation-policy${path}`, { cache: "no-store", ...init })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const message = payload?.message
    throw new Error(Array.isArray(message) ? message.join(" ") : message || `Request failed (HTTP ${response.status})`)
  }
  return payload
}

export function CancellationPolicyEditor() {
  const [versions, setVersions] = useState<Version[] | null>(null)
  const [draft, setDraft] = useState<Version | null>(null)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [helpOpen, setHelpOpen] = useState(false)
  const autoEditHandled = useRef(false)
  const [focusDraft, setFocusDraft] = useState(false)

  const load = useCallback(async () => {
    try {
      const rows: Version[] = await request("/versions")
      setVersions(rows)
      setDraft(rows.find((row) => row.status === "draft") ?? null)
      setError("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the policy.")
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const published = versions?.find((row) => row.status === "published") ?? null

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true)
    setError("")
    setNotice("")
    try {
      await action()
      setNotice(done)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.")
    } finally {
      setBusy(false)
    }
  }

  const body = (version: Version) => JSON.stringify({
    bands: version.bands, customerSummary: version.customerSummary, fullText: version.fullText, operatorText: version.operatorText,
  })

  function updateBand(key: TableKey, index: number, field: keyof Band, value: string) {
    if (!draft) return
    const rows = draft.bands[key].map((band, i) => i === index ? { ...band, [field]: Number(value) } : band)
    setDraft({ ...draft, bands: { ...draft.bands, [key]: rows } })
  }

  function addBand(key: TableKey) {
    if (!draft) return
    setDraft({ ...draft, bands: { ...draft.bands, [key]: [...draft.bands[key], { minDaysBefore: 0, refundPercent: 0 }] } })
  }

  function removeBand(key: TableKey, index: number) {
    if (!draft) return
    setDraft({ ...draft, bands: { ...draft.bands, [key]: draft.bands[key].filter((_, i) => i !== index) } })
  }

  const inputClass = "w-20 rounded-lg border border-[#cbd5d0] px-2 py-1.5 text-sm"

  // "?edit=1" (from the package review screen) goes straight to editing: reuse the open draft,
  // or start a new version from the published one. Nothing changes for customers until a
  // different admin publishes it.
  useEffect(() => {
    if (!versions || autoEditHandled.current) return
    const params = new URLSearchParams(window.location.search)
    if (params.get("edit") !== "1") return
    autoEditHandled.current = true
    const url = new URL(window.location.href)
    url.searchParams.delete("edit")
    window.history.replaceState(null, "", url)
    setFocusDraft(true)
    if (!draft && published) {
      void run(() => request("/versions", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: body(published),
      }), "You are now editing a new version of the policy. It stays a draft until a different admin publishes it.")
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versions])

  useEffect(() => {
    if (!focusDraft || !draft) return
    document.getElementById("policy-draft")?.scrollIntoView({ behavior: "smooth", block: "start" })
    setFocusDraft(false)
  }, [focusDraft, draft])

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setHelpOpen(true)} className="inline-flex items-center gap-1 text-sm font-semibold text-[#07845f] hover:underline">
          <Info className="size-4" /> How this works
        </button>
      </div>
      {error ? <p role="alert" className="text-sm font-semibold text-[#a43229]">{error}</p> : null}
      {notice ? <p role="status" className="text-sm font-semibold text-[#08734f]">{notice}</p> : null}
      {!versions && !error ? <Loader2 className="size-5 animate-spin text-[#07845f]" /> : null}

      {published ? (
        <section className="rounded-2xl border border-[#dbe2de] bg-white p-5">
          <h2 className="font-brand text-lg font-bold text-[#17201c]">Version {published.version} · published</h2>
          <p className="mt-1 text-xs text-[#68716d]">
            By {published.publishedBy} on {published.publishedAt ? new Date(published.publishedAt).toLocaleString("en-NG") : "—"}
            {published.publishReason ? ` · ${published.publishReason}` : ""}
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {TABLES.map((table) => <PolicyTable key={table.key} title={table.label} bands={published.bands[table.key]} />)}
          </div>
          {!draft ? <p className="mt-4 text-xs text-[#68716d]">To change these tables, start a new version, edit the draft, then have a different admin publish it.</p> : null}
          {!draft ? (
            <button type="button" disabled={busy} onClick={() => void run(() => request("/versions", {
              method: "POST", headers: { "Content-Type": "application/json" }, body: body(published),
            }), "Draft created from the published version.")}
              className="mt-4 rounded-lg bg-[#07845f] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
              Edit policy (starts a new version)
            </button>
          ) : null}
        </section>
      ) : null}

      {draft ? (
        <section id="policy-draft" className="space-y-5 rounded-2xl border border-[#f1e0a9] bg-[#fffdf5] p-5">
          <div>
            <h2 className="font-brand text-lg font-bold text-[#17201c]">Draft</h2>
            <p className="mt-1 text-xs text-[#68716d]">Started by {draft.createdBy} · last edited by {draft.updatedBy}. A different admin must publish it.</p>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            {TABLES.map((table) => (
              <div key={table.key} className="rounded-xl border border-[#e5ebe8] bg-white p-4">
                <p className="text-sm font-bold text-[#17201c]">{table.label}</p>
                <div className="mt-3 space-y-2">
                  {draft.bands[table.key].map((band, index) => (
                    <div key={index} className="flex items-center gap-2 text-sm text-[#49615b]">
                      <span>From</span>
                      <input type="number" min={0} aria-label={`${table.label} row ${index + 1} days`} value={band.minDaysBefore}
                        onChange={(event) => updateBand(table.key, index, "minDaysBefore", event.target.value)} className={inputClass} />
                      <span>days:</span>
                      <input type="number" min={0} max={100} aria-label={`${table.label} row ${index + 1} refund percent`} value={band.refundPercent}
                        onChange={(event) => updateBand(table.key, index, "refundPercent", event.target.value)} className={inputClass} />
                      <span>%</span>
                      <button type="button" aria-label="Remove row" onClick={() => removeBand(table.key, index)} className="text-[#a43229]">
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => addBand(table.key)} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#07845f]">
                  <Plus className="size-3.5" /> Add row
                </button>
                <div className="mt-4 border-t border-[#edf1ef] pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Customer sees</p>
                  <PolicyTable title={table.label} bands={draft.bands[table.key]} />
                </div>
              </div>
            ))}
          </div>
          <label className="block text-sm font-bold text-[#17201c]">
            Customer line (one sentence under the table)
            <input value={draft.customerSummary} maxLength={200} onChange={(event) => setDraft({ ...draft, customerSummary: event.target.value })}
              className="mt-1 block w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm font-normal" />
          </label>
          <label className="block text-sm font-bold text-[#17201c]">
            Full customer policy (behind the “Full policy” link)
            <textarea rows={5} value={draft.fullText} onChange={(event) => setDraft({ ...draft, fullText: event.target.value })}
              className="mt-1 block w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm font-normal" />
          </label>
          <label className="block text-sm font-bold text-[#17201c]">
            Operator wording (shown with all three tables at onboarding)
            <textarea rows={5} value={draft.operatorText} onChange={(event) => setDraft({ ...draft, operatorText: event.target.value })}
              className="mt-1 block w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm font-normal" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void run(() => request(`/versions/${draft.id}`, {
              method: "POST", headers: { "Content-Type": "application/json" }, body: body(draft),
            }), "Draft saved.")} className="rounded-lg border border-[#0d7d5f] bg-[#eaf9f3] px-4 py-2 text-sm font-bold text-[#0d7d5f] disabled:opacity-50">
              Save draft
            </button>
            <button type="button" disabled={busy} onClick={() => void run(() => request(`/versions/${draft.id}/discard`, { method: "POST" }), "Draft discarded.")}
              className="rounded-lg border border-[#d9dfdc] bg-white px-4 py-2 text-sm font-bold text-[#44544e] disabled:opacity-50">
              Discard
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-2 border-t border-[#f1e0a9] pt-4">
            <label className="block flex-1 text-sm font-bold text-[#17201c]">
              Reason for publishing
              <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="What changed and why (at least 10 characters)"
                className="mt-1 block w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm font-normal" />
            </label>
            <button type="button" disabled={busy || reason.trim().length < 10} onClick={() => void run(() => request(`/versions/${draft.id}/publish`, {
              method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }),
            }), "Published. New bookings now use this version; existing bookings keep theirs.")}
              className="rounded-lg bg-[#07845f] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
              Publish
            </button>
          </div>
          <p className="text-xs text-[#8a6500]">One admin saves the draft; a different admin reviews and publishes it. Unsaved edits are not published.</p>
        </section>
      ) : null}

      {versions && versions.some((row) => row.status === "retired") ? (
        <section className="rounded-2xl border border-[#dbe2de] bg-white p-5">
          <h2 className="font-brand text-lg font-bold text-[#17201c]">Earlier versions</h2>
          <ul className="mt-3 space-y-1 text-sm text-[#49615b]">
            {versions.filter((row) => row.status === "retired").map((row) => (
              <li key={row.id}>Version {row.version} · published {row.publishedAt ? new Date(row.publishedAt).toLocaleDateString("en-NG") : ""} by {row.publishedBy}{row.publishReason ? ` · ${row.publishReason}` : ""}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {helpOpen ? (
        <div role="dialog" aria-modal="true" aria-label="How the cancellation policy works" className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/50 p-4" onClick={() => setHelpOpen(false)}>
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-brand text-xl font-bold text-[#17201c]">How the cancellation policy works</h2>
              <button type="button" aria-label="Close" onClick={() => setHelpOpen(false)}><X className="size-5 text-[#68716d]" /></button>
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-[#36443f]">
              <li>Customers only see the table for what they book: Hajj, Umrah, or Standard for every other package type.</li>
              <li>Operators see and agree to all three tables. After you publish, they have 14 days to agree to the new version before their packages stop taking new bookings.</li>
              <li>Each booking keeps the version the customer accepted at their first payment. Publishing never changes existing bookings.</li>
              <li>Published versions cannot be edited. To change the policy, start a new version; a different admin must publish it.</li>
              <li>UfitGo never calculates or sends refunds. The operator refunds the customer and records it in the Partners app.</li>
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  )
}
