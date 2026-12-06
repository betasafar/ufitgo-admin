"use client"

import { useCallback, useEffect, useRef, useState } from "react"

type Payout = {
  id: string
  paymentReference: string
  operatorId: number
  operatorName: string | null
  bookingId: number
  bookingRef: string | null
  grossAmount: string
  platformCommission: string
  operatorAmount: string
  status: "awaiting_review" | "held" | "awaiting_approval" | "approved"
  holdReason: string | null
  maker: string | null
  checker: string | null
  proposalId: string | null
  bankCode: string | null
  accountNumber: string | null
  accountName: string | null
  reviews: { actor: string; action: string; reason: string; createdAt: string }[]
  paymentStatus: string
  settlementStatus: string
  refundStatus: string
  customerPaymentProvider: string | null
  walletFundingSources: { provider: string; environment: string; amountKobo: number }[] | null
  bookingStatus: string | null
}
type Destination = { id: string; bankCode: string; accountNumber: string; accountName: string }
type ProvidusDestination = Destination & { providerBankCode: string; providerBankName: string; providerAccountName: string }

function money(value: string) {
  const amount = Number(value)
  return Number.isFinite(amount) ? `₦${amount.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "Invalid amount"
}

export function ManualPayoutQueue() {
  const [items, setItems] = useState<Payout[] | null>(null)
  const [offset, setOffset] = useState(0)
  const [error, setError] = useState("")
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [destinations, setDestinations] = useState<Record<string, Destination>>({})
  const [providusDestinations, setProvidusDestinations] = useState<Record<string, ProvidusDestination>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const loadVersion = useRef(0)
  const load = useCallback(async () => {
    const version = ++loadVersion.current
    try {
      const response = await fetch(`/api/admin/settlement-policy/payout-queue?offset=${offset}`, { cache: "no-store" })
      if (!response.ok) throw new Error(`Could not load payout queue (HTTP ${response.status}).`)
      const data: unknown = await response.json()
      if (!Array.isArray(data)) throw new Error("The payout queue response was invalid.")
      if (version !== loadVersion.current) return
      setItems(data as Payout[])
      setDestinations({})
      setProvidusDestinations({})
      setError("")
    } catch (err) {
      if (version !== loadVersion.current) return
      setError(err instanceof Error ? err.message : "Could not load payout queue.")
    }
  }, [offset])
  useEffect(() => { void load() }, [load])

  async function preview(item: Payout) {
    setBusy(item.id)
    setError("")
    setDestinations(current => {
      const next = { ...current }
      delete next[item.id]
      return next
    })
    try {
      const response = await fetch(`/api/admin/settlement-policy/payout-queue/${encodeURIComponent(item.id)}/destination`, { cache: "no-store" })
      if (!response.ok) throw new Error(`Could not verify the settlement account (HTTP ${response.status}).`)
      const data: unknown = await response.json()
      if (!data || typeof data !== "object" ||
          !("id" in data) || typeof data.id !== "string" ||
          !("bankCode" in data) || typeof data.bankCode !== "string" ||
          !("accountNumber" in data) || typeof data.accountNumber !== "string" ||
          !("accountName" in data) || typeof data.accountName !== "string") {
        throw new Error("Invalid settlement account response.")
      }
      const destination: Destination = {
        id: data.id, bankCode: data.bankCode, accountNumber: data.accountNumber, accountName: data.accountName,
      }
      setDestinations(current => ({ ...current, [item.id]: destination }))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify the settlement account.")
    } finally {
      setBusy(null)
    }
  }

  async function review(item: Payout, action: "propose" | "approve" | "reject") {
    setBusy(item.id)
    setError("")
    try {
      const response = await fetch(`/api/admin/settlement-policy/payout-queue/${encodeURIComponent(item.id)}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reasons[item.id] || "", expectedDestination: action === "propose" ? destinations[item.id] : undefined,
          expectedProposalId: action === "propose" ? undefined : item.proposalId }),
      })
      const data: { message?: string | string[] } = await response.json()
      if (!response.ok) throw new Error(Array.isArray(data.message) ? data.message.join(" ") : data.message || "Review failed.")
      setReasons(current => ({ ...current, [item.id]: "" }))
      setDestinations(current => {
        const next = { ...current }
        delete next[item.id]
        return next
      })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Review failed.")
    } finally {
      setBusy(null)
    }
  }

  async function previewProvidus(item: Payout) {
    setBusy(item.id)
    setError("")
    setProvidusDestinations(current => {
      const next = { ...current }
      delete next[item.id]
      return next
    })
    try {
      const response = await fetch(`/api/admin/settlement-policy/payout-queue/${encodeURIComponent(item.id)}/providus-destination`, { cache: "no-store" })
      const data: unknown = await response.json()
      if (!response.ok) {
        const message = data && typeof data === "object" && "message" in data && typeof data.message === "string" ? data.message : "Providus destination verification failed."
        throw new Error(message)
      }
      if (!data || typeof data !== "object" ||
          !("id" in data) || typeof data.id !== "string" ||
          !("bankCode" in data) || typeof data.bankCode !== "string" ||
          !("accountNumber" in data) || typeof data.accountNumber !== "string" ||
          !("accountName" in data) || typeof data.accountName !== "string" ||
          !("providerBankCode" in data) || typeof data.providerBankCode !== "string" ||
          !("providerBankName" in data) || typeof data.providerBankName !== "string" ||
          !("providerAccountName" in data) || typeof data.providerAccountName !== "string") {
        throw new Error("Providus destination response was invalid.")
      }
      const destination: ProvidusDestination = {
        id: data.id, bankCode: data.bankCode, accountNumber: data.accountNumber, accountName: data.accountName,
        providerBankCode: data.providerBankCode, providerBankName: data.providerBankName,
        providerAccountName: data.providerAccountName,
      }
      setProvidusDestinations(current => ({ ...current, [item.id]: destination }))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Providus destination verification failed.")
    } finally {
      setBusy(null)
    }
  }

  return <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="font-brand text-lg font-bold text-[#17201c]">Manual payout queue</h2>
        <p className="mt-1 text-sm text-[#68716d]">{items?.length ? `Payments ${offset + 1}–${offset + items.length}, oldest first.` : "Payments ordered oldest first."} Amounts are snapshots; payment and booking statuses are current.</p>
      </div>
      <button type="button" onClick={() => void load()} className="rounded-lg border border-[#cfe0d8] px-3 py-2 text-sm font-bold text-[#08734f]">Refresh</button>
    </div>
    <p className="mt-4 rounded-lg bg-[#fff4df] p-3 text-sm text-[#8b5a00]">
      Customer booking payments can be accepted in manual mode, but reviews do not send money. Provider transfer processing is not yet connected.
    </p>
    {error ? <p role="alert" className="mt-4 text-sm text-red-700">{error}</p> : null}
    {!items ? <p className="mt-4 text-sm text-[#68716d]">Loading payout queue…</p>
      : items.length === 0 ? <p className="mt-4 text-sm text-[#68716d]">{offset ? "No more payouts on this page." : "No manual booking payouts are queued."}</p>
        : <div className="mt-4 space-y-3">{items.map(item => <article key={item.id} className="rounded-lg border border-[#e5eae7] p-4 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <p className="font-bold">{item.operatorName || `Operator ${item.operatorId}`} · {item.bookingRef || `Booking ${item.bookingId}`}</p>
            <p className="font-bold">{({ held: "Held for review", awaiting_review: "Awaiting proposal",
              awaiting_approval: "Awaiting second approval", approved: "Approved, not paid" })[item.status]}</p>
          </div>
          <p className="mt-2 break-all text-[#68716d]">Payment {item.paymentReference}</p>
          <p className="mt-2">Gross {money(item.grossAmount)} · Commission {money(item.platformCommission)} · Operator share <strong>{money(item.operatorAmount)}</strong></p>
          <p className="mt-2 text-[#68716d]">Payment: {item.paymentStatus} · Settlement: {item.settlementStatus} · Refund: {item.refundStatus} · Booking: {item.bookingStatus || "Unavailable"}</p>
          <p className="mt-1 text-[#68716d]">Customer payment method: {({ wallet: "UfitFlex", paystack: "Paystack", opay: "OPay" } as Record<string, string>)[item.customerPaymentProvider || ""] || "Not recorded"}. This does not confirm which provider holds the funds.</p>
          {item.walletFundingSources?.length ? <p className="mt-1 text-[#68716d]">UfitFlex debit tracking: {item.walletFundingSources.map((source, index) => (
            <span key={`${source.provider}-${source.environment}-${index}`}>{index ? " · " : ""}{source.provider} ({source.environment}): {money(String(source.amountKobo / 100))}</span>
          ))}. Callback attribution is not proof of available provider funds or payout authorization.</p> : <p className="mt-1 text-[#68716d]">No linked UfitFlex funding breakdown recorded for this payment.</p>}
          {item.accountNumber ? <p className="mt-2">Destination: {item.accountName} · {item.bankCode} · {item.accountNumber}</p> : null}
          <div className="mt-2">
            <button type="button" disabled={busy !== null} onClick={() => void previewProvidus(item)}
              className="font-bold text-[#08734f] underline disabled:opacity-50">Check Providus destination</button>
            {providusDestinations[item.id] ? <p className="mt-1">Providus preview: {providusDestinations[item.id].providerAccountName} · {providusDestinations[item.id].providerBankName} · {providusDestinations[item.id].providerBankCode} · {providusDestinations[item.id].accountNumber}. This preview does not authorize or send a payout.</p> : null}
          </div>
          {item.status === "awaiting_review" ? <div className="mt-2">
            <button type="button" disabled={busy !== null} onClick={() => void preview(item)}
              className="font-bold text-[#08734f] underline disabled:opacity-50">Check approved settlement account</button>
            {destinations[item.id] ? <p className="mt-1">Approved destination: {destinations[item.id].accountName} · {destinations[item.id].bankCode} · {destinations[item.id].accountNumber}</p> : null}
          </div> : null}
          {item.maker ? <p className="mt-2 text-[#68716d]">Proposed by {item.maker}{item.checker ? ` · Approved by ${item.checker}` : ""}</p> : null}
          {item.status === "awaiting_approval" && !item.proposalId ? <p role="alert" className="mt-2 text-red-700">The current proposal could not be verified. Contact finance support before reviewing.</p> : null}
          {item.reviews.length ? <details className="mt-2 text-[#68716d]">
            <summary className="cursor-pointer">Review history</summary>
            <ul className="mt-2 space-y-1">{item.reviews.map((entry, index) =>
              <li key={`${entry.createdAt}-${index}`}>{entry.action} by {entry.actor}: {entry.reason}</li>)}</ul>
          </details> : null}
          {item.holdReason ? <p className="mt-2 text-[#8b5a00]">{item.holdReason}</p> : null}
          {item.status === "awaiting_review" || item.status === "awaiting_approval" ? <div className="mt-3 flex flex-wrap gap-2">
            <input aria-label={`Review reason for ${item.paymentReference}`} value={reasons[item.id] || ""}
              onChange={event => setReasons(current => ({ ...current, [item.id]: event.target.value }))}
              placeholder="Review reason (at least 10 characters)" className="min-w-[220px] flex-1 rounded-lg border border-[#cfe0d8] px-3 py-2" />
            <button type="button" disabled={busy !== null || (reasons[item.id] || "").trim().length < 10 || (item.status === "awaiting_review" && !destinations[item.id]) || (item.status === "awaiting_approval" && !item.proposalId)}
              onClick={() => void review(item, item.status === "awaiting_review" ? "propose" : "approve")}
              className="rounded-lg bg-[#08734f] px-3 py-2 font-bold text-white disabled:opacity-50">
              {item.status === "awaiting_review" ? "Propose for approval" : "Approve review"}
            </button>
            {item.status === "awaiting_approval" ? <button type="button"
              disabled={busy !== null || (reasons[item.id] || "").trim().length < 10 || !item.proposalId}
              onClick={() => void review(item, "reject")}
              className="rounded-lg border border-[#cfe0d8] px-3 py-2 font-bold text-[#8b5a00] disabled:opacity-50">
              Return for review
            </button> : null}
          </div> : null}
        </article>)}</div>}
    <div className="mt-4 flex gap-2">
      <button type="button" disabled={offset === 0 || busy !== null || !items}
        onClick={() => { loadVersion.current++; setItems(null); setOffset(current => Math.max(0, current - 100)) }}
        className="rounded-lg border border-[#cfe0d8] px-3 py-2 text-sm font-bold text-[#08734f] disabled:opacity-50">Previous</button>
      <button type="button" disabled={!items || items.length < 100 || busy !== null}
        onClick={() => { loadVersion.current++; setItems(null); setOffset(current => current + 100) }}
        className="rounded-lg border border-[#cfe0d8] px-3 py-2 text-sm font-bold text-[#08734f] disabled:opacity-50">Next</button>
    </div>
  </section>
}
