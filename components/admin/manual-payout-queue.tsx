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
  status: "awaiting_review" | "held" | "awaiting_approval" | "approved" | "submitted" | "paid" | "investigation_required"
  holdReason: string | null
  payoutRoute: "manual_review" | "auto"
  payoutProvider: "providus" | "paystack"
  maker: string | null
  checker: string | null
  proposalId: string | null
  bankCode: string | null
  providerBankCode: string | null
  accountNumber: string | null
  accountName: string | null
  reviews: { actor: string; action: string; reason: string; createdAt: string }[]
  paymentStatus: string
  settlementStatus: string
  refundStatus: string
  customerPaymentProvider: string | null
  walletFundingSources: { provider: string; environment: string; amountKobo: number }[] | null
  bookingStatus: string | null
  reservedKobo: string | null
  feeBufferKobo: string | null
  reservationEnvironment: "live" | "sandbox" | null
  reservationReleased: boolean | null
  submissionStatus: "PENDING_PROVIDER" | "UNKNOWN" | "SUCCESSFUL" | "FAILED" | "REVERSED" | null
  submissionProviderRef: string | null
  submissionFailureReason: string | null
  submissionReconciliationStatus: string | null
  submissionResolvedBy: string | null
  submissionResolutionNote: string | null
}
type Destination = { id: string; bankCode: string; accountNumber: string; accountName: string }
type ProvidusDestination = Destination & { providerBankCode: string; providerBankName: string; providerAccountName: string }

function providerLabel(item: Payout) {
  return item.payoutProvider === "paystack" ? "Paystack" : "Providus"
}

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

  async function submitPayout(item: Payout) {
    setBusy(item.id)
    setError("")
    try {
      const response = await fetch(`/api/admin/settlement-policy/payout-queue/${encodeURIComponent(item.id)}/submit`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}),
      })
      const data: { message?: string | string[] } = await response.json()
      if (!response.ok) throw new Error(Array.isArray(data.message) ? data.message.join(" ") : data.message || "Submission failed.")
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed.")
    } finally {
      setBusy(null)
    }
  }

  async function reconcilePayout(item: Payout) {
    setBusy(item.id)
    setError("")
    try {
      const response = await fetch(`/api/admin/settlement-policy/payout-queue/${encodeURIComponent(item.id)}/reconcile`, { method: "POST" })
      const data: { message?: string | string[] } = await response.json()
      if (!response.ok) throw new Error(Array.isArray(data.message) ? data.message.join(" ") : data.message || "Could not check provider status.")
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check provider status.")
    } finally {
      setBusy(null)
    }
  }

  async function flagInvestigation(item: Payout) {
    setBusy(item.id)
    setError("")
    try {
      const response = await fetch(`/api/admin/settlement-policy/payout-queue/${encodeURIComponent(item.id)}/flag-investigation`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: reasons[item.id] || "" }),
      })
      const data: { message?: string | string[] } = await response.json()
      if (!response.ok) throw new Error(Array.isArray(data.message) ? data.message.join(" ") : data.message || "Could not flag for investigation.")
      setReasons(current => ({ ...current, [item.id]: "" }))
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not flag for investigation.")
    } finally {
      setBusy(null)
    }
  }

  async function previewProvidus(item: Payout) {
    const label = providerLabel(item)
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
        let message = `${label} destination verification failed.`
        if (data && typeof data === "object" && "message" in data && typeof data.message === "string") {
          message = data.message
        }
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
        throw new Error(`${label} destination response was invalid.`)
      }
      const destination: ProvidusDestination = {
        id: data.id, bankCode: data.bankCode, accountNumber: data.accountNumber, accountName: data.accountName,
        providerBankCode: data.providerBankCode, providerBankName: data.providerBankName,
        providerAccountName: data.providerAccountName,
      }
      setProvidusDestinations(current => ({ ...current, [item.id]: destination }))
    } catch (err) {
      setError(err instanceof Error ? err.message : `${label} destination verification failed.`)
    } finally {
      setBusy(null)
    }
  }

  let queueDescription = "Payments ordered oldest first."
  if (items?.length) {
    queueDescription = `Payments ${offset + 1}–${offset + items.length}, oldest first.`
  }

  let queueContent
  if (!items) {
    queueContent = <p className="mt-4 text-sm text-[#68716d]">Loading payout queue…</p>
  } else if (items.length === 0) {
    let emptyMessage = "No manual booking payouts are queued."
    if (offset) emptyMessage = "No more payouts on this page."
    queueContent = <p className="mt-4 text-sm text-[#68716d]">{emptyMessage}</p>
  } else {
    queueContent = <div className="mt-4 space-y-3">{items.map(item => {
      const provider = providerLabel(item)
      const statusLabels: Record<Payout["status"], string> = {
        held: "Held for review", awaiting_review: "Awaiting proposal",
        awaiting_approval: "Awaiting second approval", approved: "Approved, not paid",
        submitted: `Submitted to ${provider}`, paid: `Paid (confirmed by ${provider})`,
        investigation_required: "Investigation required",
      }
      const paymentMethodLabels: Record<string, string> = { wallet: "UfitFlex", paystack: "Paystack", opay: "OPay" }
      const paymentMethod = paymentMethodLabels[item.customerPaymentProvider || ""] || "Not recorded"
      const reason = reasons[item.id] || ""
      const reasonIsValid = reason.trim().length >= 10
      const isReviewable = item.status === "awaiting_review" || item.status === "awaiting_approval"
      const isBusy = busy !== null

      let reservationNotice = null
      const environmentLabel = item.reservationEnvironment === "sandbox" ? "sandbox " : ""
      if (item.status === "approved" || item.status === "submitted") {
        if (item.reservedKobo && !item.reservationReleased) {
          reservationNotice = <p className="mt-1 text-[#08734f]">{provider} {environmentLabel}funds reserved: {money(String(Number(item.reservedKobo) / 100))} (includes an estimated {money(String(Number(item.feeBufferKobo) / 100))} transfer-fee buffer against the latest reviewed statement). Reserved is not the same as paid.</p>
        } else {
          reservationNotice = <p role="alert" className="mt-1 text-red-700">Approved with no recorded fund reservation. Do not submit for payout; contact engineering.</p>
        }
      } else if (item.status === "paid" && item.reservedKobo) {
        reservationNotice = <p className="mt-1 text-[#68716d]">Reserved funds ({money(String(Number(item.reservedKobo) / 100))}) were released after {provider} confirmed this payout.</p>
      }
      let previousFailure = null
      if (item.submissionStatus === "REVERSED" && item.status !== "submitted") {
        previousFailure = <p role="alert" className="mt-2 rounded-lg bg-[#fdecec] p-3 text-red-700">
          {provider} reversed the previous transfer after confirming it{item.submissionProviderRef ? ` (reference ${item.submissionProviderRef})` : ""}: {item.submissionFailureReason || "no reason given"}. The operator was told it was paid and has been notified it was returned. Check the settlement account, then review and propose it again.
        </p>
      } else if (item.submissionStatus === "FAILED" && item.status !== "submitted") {
        previousFailure = <p role="status" className="mt-2 rounded-lg bg-[#fdecec] p-3 text-red-700">
            Previous transfer failed at {provider}{item.submissionProviderRef ? ` (reference ${item.submissionProviderRef})` : ""}: {item.submissionFailureReason || "no reason given"}. Its reserved funds were released. Review and propose it again.
          </p>
      }

      let primaryAction: "propose" | "approve" | null = null
      if (item.status === "awaiting_review") primaryAction = "propose"
      if (item.status === "awaiting_approval") primaryAction = "approve"

      let primaryDisabled = isBusy || !reasonIsValid
      if (item.status === "awaiting_review" && !destinations[item.id]) primaryDisabled = true
      if (item.status === "awaiting_approval" && !item.proposalId) primaryDisabled = true

      let primaryReviewLabel = "Approve review"
      if (item.status === "awaiting_review") primaryReviewLabel = "Propose for approval"

      return <article key={item.id} className="rounded-lg border border-[#e5eae7] p-4 text-sm">
        <div className="flex flex-wrap justify-between gap-2">
          <p className="font-bold">{item.operatorName || `Operator ${item.operatorId}`} · {item.bookingRef || `Booking ${item.bookingId}`}</p>
          <p className="font-bold"><span className="mr-2 rounded-full bg-[#f3f6f4] px-2 py-0.5 text-xs text-[#17201c]">Pays from {provider}</span>{item.payoutRoute === "auto" ? <span className="mr-2 rounded-full bg-[#eaf7f1] px-2 py-0.5 text-xs text-[#08734f]">Automatic</span> : null}{statusLabels[item.status]}</p>
        </div>
        {item.payoutRoute === "auto" && item.status === "awaiting_review" ? <p className="mt-1 text-[#68716d]">Queued for automatic {provider} payout within the configured limits. If it falls outside policy it moves back to manual review.</p> : null}
        <p className="mt-2 break-all text-[#68716d]">Payment {item.paymentReference}</p>
        <p className="mt-2">Gross {money(item.grossAmount)} · Commission {money(item.platformCommission)} · Operator share <strong>{money(item.operatorAmount)}</strong></p>
        <p className="mt-2 text-[#68716d]">Payment: {item.paymentStatus} · Settlement: {item.settlementStatus} · Refund: {item.refundStatus} · Booking: {item.bookingStatus || "Unavailable"}</p>
        <p className="mt-1 text-[#68716d]">Customer payment method: {paymentMethod}. This does not confirm which provider holds the funds.</p>
        {item.walletFundingSources?.length ? <p className="mt-1 text-[#68716d]">UfitFlex debit tracking: {item.walletFundingSources.map((source, index) => (
          <span key={`${source.provider}-${source.environment}-${index}`}>{index ? " · " : ""}{source.provider} ({source.environment}): {money(String(source.amountKobo / 100))}</span>
        ))}. Callback attribution is not proof of available provider funds or payout authorization.</p> : <p className="mt-1 text-[#68716d]">No linked UfitFlex funding breakdown recorded for this payment.</p>}
        {item.accountNumber ? <p className="mt-2">Destination: {item.accountName} · {item.bankCode}{item.providerBankCode ? ` (${provider} ${item.providerBankCode})` : ""} · {item.accountNumber}</p> : null}
        {previousFailure}
        {reservationNotice}
        {item.status === "approved" ? <div className="mt-2"><button type="button" disabled={isBusy} onClick={() => void submitPayout(item)} className="rounded-lg bg-[#08734f] px-3 py-2 font-bold text-white disabled:opacity-50">Submit payout</button></div> : null}
        {item.status === "submitted" ? <div className="mt-2 rounded-lg bg-[#f3f6f4] p-3">
          <p>Provider submission: <strong>{({ PENDING_PROVIDER: `Pending with ${provider}`, UNKNOWN: "Outcome unknown — needs investigation", SUCCESSFUL: "Confirmed successful", FAILED: `Failed at ${provider}` } as Record<string, string>)[item.submissionStatus || ""] || "Not recorded"}</strong>{item.submissionProviderRef ? ` · Reference ${item.submissionProviderRef}` : ""}</p>
          {item.submissionFailureReason ? <p className="mt-1 text-[#8b5a00]">{item.submissionFailureReason}</p> : null}
          {item.submissionStatus && item.submissionStatus !== "SUCCESSFUL" && item.submissionStatus !== "FAILED" ? <div className="mt-2 flex flex-wrap items-start gap-2">
            <button type="button" disabled={isBusy} onClick={() => void reconcilePayout(item)} className="rounded-lg border border-[#cfe0d8] px-3 py-2 text-sm font-bold text-[#08734f] disabled:opacity-50">Check provider status</button>
            <input aria-label={`Investigation reason for ${item.paymentReference}`} value={reason}
              onChange={event => setReasons(current => ({ ...current, [item.id]: event.target.value }))}
              placeholder="Investigation reason (at least 10 characters)" className="min-w-[220px] flex-1 rounded-lg border border-[#cfe0d8] px-3 py-2" />
            <button type="button" disabled={isBusy || !reasonIsValid} onClick={() => void flagInvestigation(item)} className="rounded-lg border border-[#cfe0d8] px-3 py-2 text-sm font-bold text-[#8b5a00] disabled:opacity-50">Flag for investigation</button>
          </div> : null}
        </div> : null}
        {item.status === "investigation_required" ? <div className="mt-2 rounded-lg bg-[#fdecec] p-3">
          <p className="font-bold text-red-700">Reserved funds remain locked until this payout's outcome is confirmed directly with {provider}.</p>
          {item.submissionResolvedBy ? <p className="mt-1 text-[#68716d]">Flagged by {item.submissionResolvedBy}{item.submissionResolutionNote ? `: ${item.submissionResolutionNote}` : ""}</p> : null}
          {item.submissionStatus === "PENDING_PROVIDER" ? <button type="button" disabled={isBusy} onClick={() => void reconcilePayout(item)} className="mt-2 rounded-lg border border-[#cfe0d8] bg-white px-3 py-2 text-sm font-bold text-[#08734f] disabled:opacity-50">Check provider status</button> : null}
        </div> : null}
        <div className="mt-2">
          <button type="button" disabled={isBusy} onClick={() => void previewProvidus(item)} className="font-bold text-[#08734f] underline disabled:opacity-50">Check {provider} destination</button>
          {providusDestinations[item.id] ? <p className="mt-1">{provider} preview: {providusDestinations[item.id].providerAccountName} · {providusDestinations[item.id].providerBankName} · {providusDestinations[item.id].providerBankCode} · {providusDestinations[item.id].accountNumber}. This preview does not authorize or send a payout.</p> : null}
        </div>
        {item.status === "awaiting_review" ? <div className="mt-2">
          <button type="button" disabled={isBusy} onClick={() => void preview(item)} className="font-bold text-[#08734f] underline disabled:opacity-50">Check approved settlement account</button>
          {destinations[item.id] ? <p className="mt-1">Approved destination: {destinations[item.id].accountName} · {destinations[item.id].bankCode} · {destinations[item.id].accountNumber}</p> : null}
        </div> : null}
        {item.maker ? <p className="mt-2 text-[#68716d]">Proposed by {item.maker}{item.checker ? ` · Approved by ${item.checker}` : ""}</p> : null}
        {item.status === "awaiting_approval" && !item.proposalId ? <p role="alert" className="mt-2 text-red-700">The current proposal could not be verified. Contact finance support before reviewing.</p> : null}
        {item.reviews.length ? <details className="mt-2 text-[#68716d]">
          <summary className="cursor-pointer">Review history</summary>
          <ul className="mt-2 space-y-1">{item.reviews.map((entry, index) => <li key={`${entry.createdAt}-${index}`}>{entry.action} by {entry.actor}: {entry.reason}</li>)}</ul>
        </details> : null}
        {item.holdReason ? <p className="mt-2 text-[#8b5a00]">{item.holdReason}</p> : null}
        {isReviewable ? <div className="mt-3 flex flex-wrap gap-2">
          <input aria-label={`Review reason for ${item.paymentReference}`} value={reason}
            onChange={event => setReasons(current => ({ ...current, [item.id]: event.target.value }))}
            placeholder="Review reason (at least 10 characters)" className="min-w-[220px] flex-1 rounded-lg border border-[#cfe0d8] px-3 py-2" />
          {primaryAction ? <button type="button" disabled={primaryDisabled} onClick={() => void review(item, primaryAction)} className="rounded-lg bg-[#08734f] px-3 py-2 font-bold text-white disabled:opacity-50">{primaryReviewLabel}</button> : null}
          {item.status === "awaiting_approval" ? <button type="button" disabled={isBusy || !reasonIsValid || !item.proposalId} onClick={() => void review(item, "reject")} className="rounded-lg border border-[#cfe0d8] px-3 py-2 font-bold text-[#8b5a00] disabled:opacity-50">Return for review</button> : null}
        </div> : null}
      </article>
    })}</div>
  }

  return <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="font-brand text-lg font-bold text-[#17201c]">Manual payout queue</h2>
        <p className="mt-1 text-sm text-[#68716d]">{queueDescription} Amounts are snapshots; payment and booking statuses are current.</p>
      </div>
      <button type="button" onClick={() => void load()} className="rounded-lg border border-[#cfe0d8] px-3 py-2 text-sm font-bold text-[#08734f]">Refresh</button>
    </div>
    <p className="mt-4 rounded-lg bg-[#fff4df] p-3 text-sm text-[#8b5a00]">
      Each payout is sent from the provider that holds the customer&apos;s money (Providus or Paystack). Approval verifies
      the operator&apos;s account with that provider and reserves funds against its latest reviewed statement for the
      active environment (sandbox or live, set by that provider&apos;s keys). After submitting,
      the status is checked automatically: a confirmed payout is marked paid and the operator is notified; a failed
      transfer releases its funds and returns to the queue.
    </p>
    {error ? <p role="alert" className="mt-4 text-sm text-red-700">{error}</p> : null}
    {queueContent}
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
