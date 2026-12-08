"use client"

import { useCallback, useEffect, useState } from "react"
import { Loader2 } from "lucide-react"

type Outcome = {
  outcome: "refunded" | "not_refunded"
  amount: string | null
  refundedOn: string | null
  reference: string | null
  reason: string | null
  recordedBy: string
  recordedAt: string
}
type Cancellation = {
  bookingId: number
  bookingRef: string | null
  packageName: string | null
  operatorId: number
  cancelledBy: string
  cancelledAt: string
  departureDate: string | null
  daysBeforeDeparture: number | null
  departureDateUnknown: boolean
  tableKey: "hajj" | "umrah" | "standard"
  refundPercent: number
  policyVersion: number
  outcomeDueAt: string
  payoutReleasedAt: string | null
  latestOutcome: Outcome | null
}

const FILTERS = [
  { key: "awaiting", label: "Awaiting refund record" },
  { key: "overdue", label: "Overdue" },
  { key: "all", label: "All" },
] as const

const TABLE_LABELS = { hajj: "Hajj", umrah: "Umrah", standard: "Standard" }

const date = (value: string) => new Date(value).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })

/** Cancelled paid bookings, the band that applied, and what the operator says they refunded. */
export function CancellationsList() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("awaiting")
  const [rows, setRows] = useState<Cancellation[] | null>(null)
  const [error, setError] = useState("")
  const [reasons, setReasons] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState<number | null>(null)

  const load = useCallback(async () => {
    setRows(null)
    try {
      const response = await fetch(`/api/admin/cancellation-policy/cancellations?filter=${filter}`, { cache: "no-store" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || `Could not load cancellations (HTTP ${response.status}).`)
      setRows(Array.isArray(payload) ? payload : [])
      setError("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load cancellations.")
    }
  }, [filter])
  useEffect(() => { void load() }, [load])

  async function release(row: Cancellation) {
    setBusy(row.bookingId)
    setError("")
    try {
      const response = await fetch(`/api/admin/cancellation-policy/cancellations/${row.bookingId}/release-payout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reasons[row.bookingId] || "" }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Could not release the payout.")
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not release the payout.")
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button key={item.key} type="button" onClick={() => setFilter(item.key)}
            className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${filter === item.key ? "border-[#0d7d5f] bg-[#eaf9f3] text-[#0d7d5f]" : "border-[#d9dfdc] bg-white text-[#44544e]"}`}>
            {item.label}
          </button>
        ))}
      </div>
      {error ? <p role="alert" className="text-sm font-semibold text-[#a43229]">{error}</p> : null}
      {!rows && !error ? <Loader2 className="size-5 animate-spin text-[#07845f]" /> : null}
      {rows?.length === 0 ? <p className="text-sm text-[#68716d]">No cancellations here.</p> : null}
      {rows?.map((row) => {
        const overdue = !row.latestOutcome && new Date(row.outcomeDueAt) < new Date()
        return (
          <article key={row.bookingId} className={`rounded-2xl border bg-white p-5 ${overdue ? "border-[#f4d0ca]" : "border-[#dbe2de]"}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-bold text-[#17201c]">{row.bookingRef || `Booking ${row.bookingId}`} · {row.packageName || "Package"}</p>
                <p className="mt-1 text-sm text-[#49615b]">
                  Operator {row.operatorId} · cancelled by {row.cancelledBy} on {date(row.cancelledAt)} ·{" "}
                  {row.departureDateUnknown ? "departure date not yet confirmed" : `departs ${date(row.departureDate as string)}`}
                </p>
              </div>
              <span className="rounded-full bg-[#fff6dc] px-3 py-1 text-sm font-bold text-[#8a6500]">
                {TABLE_LABELS[row.tableKey]}
                {row.departureDateUnknown ? " · date unconfirmed" : ` · ${row.daysBeforeDeparture} days`}
                {" · "}{row.refundPercent === 0 ? "No refund" : `${row.refundPercent}% refund`}
              </span>
            </div>
            <div className="mt-3 text-sm">
              {row.latestOutcome ? (
                row.latestOutcome.outcome === "refunded" ? (
                  <p className="text-[#08734f]">
                    Refunded ₦{Number(row.latestOutcome.amount).toLocaleString("en-NG", { minimumFractionDigits: 2 })} on {row.latestOutcome.refundedOn ? date(row.latestOutcome.refundedOn) : "—"} · ref {row.latestOutcome.reference}
                  </p>
                ) : (
                  <p className="text-[#a43229]">Not refunded: {row.latestOutcome.reason}</p>
                )
              ) : (
                <p className={overdue ? "font-semibold text-[#a43229]" : "text-[#68716d]"}>
                  {overdue ? "Overdue: " : ""}operator must record the refund by {date(row.outcomeDueAt)}
                </p>
              )}
              <p className="mt-1 text-xs text-[#78817d]">
                Policy version {row.policyVersion} · {row.payoutReleasedAt ? `payout hold released ${date(row.payoutReleasedAt)}` : "unsent payouts held"}
              </p>
            </div>
            {!row.payoutReleasedAt ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <input aria-label={`Release reason for booking ${row.bookingId}`} value={reasons[row.bookingId] || ""}
                  onChange={(event) => setReasons((current) => ({ ...current, [row.bookingId]: event.target.value }))}
                  placeholder="Why release the payout without a refund record (at least 10 characters)"
                  className="min-w-[260px] flex-1 rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
                <button type="button" disabled={busy !== null || (reasons[row.bookingId] || "").trim().length < 10} onClick={() => void release(row)}
                  className="rounded-lg border border-[#d9dfdc] bg-white px-3 py-2 text-sm font-bold text-[#44544e] disabled:opacity-50">
                  Release payout
                </button>
              </div>
            ) : null}
          </article>
        )
      })}
    </section>
  )
}
