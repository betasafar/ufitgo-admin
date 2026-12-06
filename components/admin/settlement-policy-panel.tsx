"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"

type Policy = {
  id: string
  mode: "DIRECT_BANK" | "IN_APP_WALLET" | "MANUAL"
  effectiveAt: string
  actor: string
  reason: string
  cancelledAt: string | null
  cancelledBy: string | null
  cancelReason: string | null
}

type Readiness = {
  centralPolicyEnabled: boolean
  wallet: {
    ready: boolean
    creditWorkerEnabled: boolean
    idempotencyVerified: boolean
  }
  directBank: { ready: boolean }
  manual: { ready: boolean }
}

function isReadiness(value: unknown): value is Readiness {
  if (typeof value !== "object" || value === null) return false
  const candidate = value as Record<string, unknown>
  if (typeof candidate.centralPolicyEnabled !== "boolean") return false
  if (typeof candidate.wallet !== "object" || candidate.wallet === null) return false
  if (typeof candidate.directBank !== "object" || candidate.directBank === null) return false
  if (typeof candidate.manual !== "object" || candidate.manual === null) return false
  const wallet = candidate.wallet as Record<string, unknown>
  const directBank = candidate.directBank as Record<string, unknown>
  const manual = candidate.manual as Record<string, unknown>
  return typeof wallet.ready === "boolean" &&
    typeof wallet.creditWorkerEnabled === "boolean" &&
    typeof wallet.idempotencyVerified === "boolean" &&
    typeof directBank.ready === "boolean" &&
    typeof manual.ready === "boolean"
}

function statusClass(ready: boolean) {
  return ready
    ? "bg-[#eaf7f1] text-[#08734f]"
    : "bg-[#fff4df] text-[#8b5a00]"
}

export function SettlementPolicyPanel() {
  const [policies, setPolicies] = useState<Policy[] | null>(null)
  const [readiness, setReadiness] = useState<Readiness | null>(null)
  const [policyError, setPolicyError] = useState("")
  const [readinessError, setReadinessError] = useState("")
  const [mode, setMode] = useState<Policy["mode"]>("IN_APP_WALLET")
  const [effectiveAt, setEffectiveAt] = useState("")
  const [reason, setReason] = useState("")
  const [cancelReason, setCancelReason] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [policyResult, readinessResult] = await Promise.allSettled([
      fetch("/api/admin/settlement-policy", { cache: "no-store" }),
      fetch("/api/admin/settlement-policy/readiness", { cache: "no-store" }),
    ])

    if (policyResult.status === "rejected") {
      setPolicyError("Could not reach the settlement policy service.")
    } else if (!policyResult.value.ok) {
      setPolicyError(`Could not load policy history (HTTP ${policyResult.value.status}).`)
    } else {
      try {
        const data: unknown = await policyResult.value.json()
        if (!Array.isArray(data)) throw new Error("Invalid policy history response.")
        setPolicies(data as Policy[])
        setPolicyError("")
      } catch {
        setPolicyError("The policy history response was invalid.")
      }
    }

    if (readinessResult.status === "rejected") {
      setReadinessError("Could not reach the readiness service.")
    } else if (!readinessResult.value.ok) {
      setReadinessError(`Readiness is unavailable (HTTP ${readinessResult.value.status}).`)
    } else {
      try {
        const data: unknown = await readinessResult.value.json()
        if (!isReadiness(data)) throw new Error("Invalid readiness response.")
        setReadiness(data)
        setReadinessError("")
      } catch {
        setReadinessError("The readiness response was invalid.")
      }
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function submit(path: string, payload: object) {
    setBusy(true)
    setError("")
    try {
      const response = await fetch(`/api/admin/settlement-policy${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data: { message?: string | string[] } = await response.json()
      if (!response.ok) {
        throw new Error(Array.isArray(data.message) ? data.message.join(" ") : data.message || "Policy update failed")
      }
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Policy update failed")
    } finally {
      setBusy(false)
    }
  }

  const modeReady = mode === "IN_APP_WALLET" ? readiness?.wallet.ready : mode === "MANUAL" ? readiness?.manual.ready : readiness?.directBank.ready
  const canSchedule = readiness?.centralPolicyEnabled === true && modeReady === true

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-brand text-lg font-bold text-[#17201c]">How operators receive their share</h2>
            <p className="mt-1 text-sm text-[#68716d]">Applies to new payments. Existing payments keep their original route.</p>
          </div>
          <Link
            href="/dashboard/settings?tab=fees&collapsedFees=early-exit,ufitflex-withdrawals,wefit-save,pilgrim-fx,halal-lock,intelligence,kyc-tiers,plan-check,auto-save,face-check,post-change-cap,grace-period,drop-threshold"
            className="rounded-lg border border-[#cfe0d8] bg-[#f4faf7] px-3 py-2 text-sm font-bold text-[#08734f] hover:bg-[#eaf7f1]"
          >
            Set who pays card fees
          </Link>
        </div>
        <p className="mt-4 rounded-lg bg-[#f5f8f6] px-3 py-2 text-sm text-[#52605a]">
          This controls operator payouts—not whether the customer or UfitGo pays the card fee.
        </p>

        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <div className="rounded-lg border border-[#e5eae7] p-3">
            <p className="text-xs text-[#68716d]">Central policy</p>
            <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${readiness ? statusClass(readiness.centralPolicyEnabled) : "bg-[#f0f2f1] text-[#68716d]"}`}>
              {readiness ? readiness.centralPolicyEnabled ? "Enabled" : "Disabled" : "Checking"}
            </span>
          </div>
          <div className="rounded-lg border border-[#e5eae7] p-3">
            <p className="text-xs text-[#68716d]">Operator wallet</p>
            <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${readiness ? statusClass(readiness.wallet.ready) : "bg-[#f0f2f1] text-[#68716d]"}`}>
              {readiness ? readiness.wallet.ready ? "Ready" : "Not ready" : "Checking"}
            </span>
          </div>
          <div className="rounded-lg border border-[#e5eae7] p-3">
            <p className="text-xs text-[#68716d]">Direct bank</p>
            <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${readiness ? statusClass(readiness.directBank.ready) : "bg-[#f0f2f1] text-[#68716d]"}`}>
              {readiness ? readiness.directBank.ready ? "Ready" : "Not ready" : "Checking"}
            </span>
          </div>
        </div>
        {readinessError && <p role="status" className="mt-3 text-sm text-amber-800">{readinessError} The server will still enforce readiness checks.</p>}
      </section>

      <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm sm:p-6">
        <h3 className="font-bold text-[#17201c]">Schedule a change</h3>
        <p className="mt-1 text-sm text-[#68716d]">Changes take effect at the selected time. A reason is saved for audit.</p>
        <form className="mt-4 grid gap-3 md:grid-cols-2" onSubmit={(event) => {
          event.preventDefault()
          const time = new Date(effectiveAt)
          if (!effectiveAt || !Number.isFinite(time.getTime()) || time.getTime() < Date.now() + 300000) {
            setError("Choose a date and time at least five minutes from now.")
            return
          }
          void submit("", { mode, effectiveAt: time.toISOString(), reason })
        }}>
          <label className="text-sm font-medium text-[#42504a]">Payout route
            <select className="mt-1 block w-full rounded-lg border border-[#d3dad7] bg-white p-2.5 text-[#17201c]" value={mode} onChange={(e) => setMode(e.target.value as Policy["mode"])}>
              <option value="IN_APP_WALLET">Operator wallet</option>
              <option value="DIRECT_BANK">Direct bank</option>
              <option value="MANUAL">Manual admin payout (not ready)</option>
            </select>
          </label>
          <label className="text-sm font-medium text-[#42504a]">Effective date and time
            <input required type="datetime-local" className="mt-1 block w-full rounded-lg border border-[#d3dad7] bg-white p-2.5 text-[#17201c]" value={effectiveAt} onChange={(e) => setEffectiveAt(e.target.value)} />
          </label>
          <label className="text-sm font-medium text-[#42504a] md:col-span-2">Audit reason
            <input required minLength={10} maxLength={1000} className="mt-1 block w-full rounded-lg border border-[#d3dad7] bg-white p-2.5 text-[#17201c]" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="At least 10 characters" />
          </label>
          <div className="md:col-span-2">
            <button disabled={busy || !canSchedule} className="rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? "Saving…" : "Schedule payout route"}
            </button>
            {readiness && !readiness.centralPolicyEnabled && <p className="mt-2 text-xs text-[#68716d]">Central policy is disabled on this service.</p>}
            {readiness && readiness.centralPolicyEnabled && modeReady === false && (
              <p className="mt-2 text-xs text-[#68716d]">
                {mode === "IN_APP_WALLET"
                  ? `Wallet route needs ${readiness.wallet.creditWorkerEnabled ? "" : "the credit worker"}${!readiness.wallet.creditWorkerEnabled && !readiness.wallet.idempotencyVerified ? " and " : ""}${readiness.wallet.idempotencyVerified ? "" : "verified idempotency"} enabled.`
                  : mode === "MANUAL" ? "Manual admin payouts are not ready yet." : "Direct-bank settlement is not verified yet."}
              </p>
            )}
          </div>
        </form>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      </section>

      <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm sm:p-6">
        <h3 className="font-bold text-[#17201c]">Policy history</h3>
        {policyError && <p role="alert" className="mt-3 text-sm text-red-700">{policyError}</p>}
        {policies === null && !policyError && <p className="mt-3 text-sm text-[#68716d]">Loading history…</p>}
        {policies?.length === 0 && !policyError && <p className="mt-3 text-sm text-[#68716d]">No central policy yet. Operator settings remain in effect.</p>}
        <div className="mt-3 space-y-2">
          {policies?.map((policy) => {
            const isFuture = new Date(policy.effectiveAt).getTime() > Date.now()
            const status = policy.cancelledAt ? "Cancelled" : isFuture ? "Scheduled" : "Effective or superseded"
            return (
              <details key={policy.id} className="rounded-lg border border-[#e5eae7] p-3 text-sm">
                <summary className="flex cursor-pointer flex-wrap items-center gap-2 font-semibold text-[#17201c]">
                  {policy.mode === "IN_APP_WALLET" ? "Operator wallet" : policy.mode === "MANUAL" ? "Manual admin payout" : "Direct bank"}
                  <span className="font-normal text-[#68716d]">{new Date(policy.effectiveAt).toLocaleString()}</span>
                  <span className="ml-auto rounded-full bg-[#f0f2f1] px-2 py-1 text-xs">{status}</span>
                </summary>
                <p className="mt-2 text-[#68716d]">{policy.actor} · {policy.reason}</p>
                {policy.cancelledAt && <p className="mt-1 text-[#68716d]">Cancelled by {policy.cancelledBy}: {policy.cancelReason}</p>}
                {!policy.cancelledAt && isFuture && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input aria-label="Cancellation reason" minLength={10} maxLength={1000} className="min-w-60 flex-1 rounded-lg border border-[#d3dad7] p-2" placeholder="Cancellation reason (at least 10 characters)" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
                    <button type="button" disabled={busy || cancelReason.trim().length < 10} className="rounded-lg border px-3 py-2 disabled:opacity-50" onClick={() => void submit(`/${encodeURIComponent(policy.id)}/cancel`, { reason: cancelReason })}>Cancel scheduled change</button>
                  </div>
                )}
              </details>
            )
          })}
        </div>
      </section>
    </div>
  )
}
