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

const ROUTES: { mode: Policy["mode"]; label: string; description: string }[] = [
  { mode: "IN_APP_WALLET", label: "Operator wallet", description: "Credited to the operator's in-app wallet. They withdraw it themselves." },
  { mode: "DIRECT_BANK", label: "Direct bank", description: "Sent straight to the operator's bank account." },
  { mode: "MANUAL", label: "Manual admin payout", description: "Held in the manual payout queue for an admin to review and pay." },
]

const ROUTE_LABELS = Object.fromEntries(ROUTES.map((route) => [route.mode, route.label])) as Record<Policy["mode"], string>

function isRouteReady(readiness: Readiness, mode: Policy["mode"]) {
  if (mode === "IN_APP_WALLET") return readiness.wallet.ready
  if (mode === "MANUAL") return readiness.manual.ready
  return readiness.directBank.ready
}

function readyLabel(ready: boolean | undefined) {
  if (ready === undefined) return "Checking"
  return ready ? "Ready" : "Not ready"
}

function notReadyReason(readiness: Readiness, mode: Policy["mode"]) {
  if (mode === "IN_APP_WALLET") {
    const missing = [
      !readiness.wallet.creditWorkerEnabled && "the credit worker",
      !readiness.wallet.idempotencyVerified && "verified idempotency",
    ].filter(Boolean)
    return missing.length > 0 ? `Needs ${missing.join(" and ")}.` : "Not ready yet."
  }
  return mode === "MANUAL" ? "Manual payouts are not ready yet." : "Direct-bank settlement is not verified yet."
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

  const now = Date.now()
  const live = (policies ?? []).filter((policy) => !policy.cancelledAt)
  const active = live
    .filter((policy) => new Date(policy.effectiveAt).getTime() <= now)
    .sort((a, b) => new Date(b.effectiveAt).getTime() - new Date(a.effectiveAt).getTime())[0]
  const upcoming = live
    .filter((policy) => new Date(policy.effectiveAt).getTime() > now)
    .sort((a, b) => new Date(a.effectiveAt).getTime() - new Date(b.effectiveAt).getTime())[0]

  const modeReady = readiness ? isRouteReady(readiness, mode) : undefined
  const canSchedule = readiness?.centralPolicyEnabled === true && modeReady === true

  return (
    <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#07845f]">Step 1</p>
          <h2 className="mt-1 font-brand text-lg font-bold text-[#17201c]">Where the operator&apos;s share goes</h2>
          <p className="mt-1 text-sm text-[#68716d]">Applies to new payments only. Existing payments keep their original route.</p>
        </div>
        <Link
          href="/dashboard/settings?tab=fees&collapsedFees=early-exit,ufitflex-withdrawals,wefit-save,pilgrim-fx,halal-lock,intelligence,kyc-tiers,plan-check,auto-save,face-check,post-change-cap,grace-period,drop-threshold"
          className="text-sm font-semibold text-[#08734f] underline-offset-2 hover:underline"
        >
          Looking for card fees?
        </Link>
      </div>

      <div className="mt-4 rounded-xl border border-[#e5eae7] bg-[#f7faf8] p-4">
        <p className="text-xs text-[#68716d]">Current route</p>
        {policyError && <p role="alert" className="mt-1 text-sm text-red-700">{policyError}</p>}
        {!policyError && policies === null && <p className="mt-1 text-sm text-[#68716d]">Loading…</p>}
        {!policyError && policies !== null && (
          <>
            <p className="mt-1 text-lg font-bold text-[#17201c]">
              {active ? ROUTE_LABELS[active.mode] : "Each operator's own setting"}
            </p>
            <p className="text-xs text-[#68716d]">
              {active ? `Since ${new Date(active.effectiveAt).toLocaleString()}` : "No central route has been set yet."}
            </p>
            {upcoming && (
              <p className="mt-3 rounded-lg bg-[#fff4df] px-3 py-2 text-sm text-[#8b5a00]">
                Switching to <strong>{ROUTE_LABELS[upcoming.mode]}</strong> on {new Date(upcoming.effectiveAt).toLocaleString()}.
              </p>
            )}
          </>
        )}
        {readiness && !readiness.centralPolicyEnabled && (
          <p className="mt-3 text-sm text-[#8b5a00]">Central routing is switched off on the server, so new changes can&apos;t be scheduled.</p>
        )}
        {readinessError && <p role="status" className="mt-3 text-sm text-amber-800">{readinessError} The server still enforces readiness checks.</p>}
      </div>

      <form className="mt-5 space-y-4" onSubmit={(event) => {
        event.preventDefault()
        const time = new Date(effectiveAt)
        if (!effectiveAt || !Number.isFinite(time.getTime()) || time.getTime() < Date.now() + 300000) {
          setError("Choose a date and time at least five minutes from now.")
          return
        }
        void submit("", { mode, effectiveAt: time.toISOString(), reason })
      }}>
        <fieldset>
          <legend className="text-sm font-bold text-[#17201c]">Change route</legend>
          <div className="mt-2 grid gap-2 md:grid-cols-3">
            {ROUTES.map((route) => {
              const ready = readiness ? isRouteReady(readiness, route.mode) : undefined
              const selected = mode === route.mode
              return (
                <label key={route.mode} className={`cursor-pointer rounded-xl border p-3 text-sm ${selected ? "border-[#07845f] bg-[#f4faf7]" : "border-[#e5eae7] hover:bg-[#f7faf8]"}`}>
                  <span className="flex items-center gap-2">
                    <input type="radio" name="route" value={route.mode} checked={selected} onChange={() => setMode(route.mode)} />
                    <span className="font-bold text-[#17201c]">{route.label}</span>
                    <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-bold ${ready === undefined ? "bg-[#f0f2f1] text-[#68716d]" : statusClass(ready)}`}>
                      {readyLabel(ready)}
                    </span>
                  </span>
                  <span className="mt-1 block text-[#68716d]">{route.description}</span>
                  {readiness && ready === false && <span className="mt-1 block text-xs text-[#8b5a00]">{notReadyReason(readiness, route.mode)}</span>}
                </label>
              )
            })}
          </div>
        </fieldset>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-sm font-medium text-[#42504a]">Starts on
            <input required type="datetime-local" className="mt-1 block w-full rounded-lg border border-[#d3dad7] bg-white p-2.5 text-[#17201c]" value={effectiveAt} onChange={(e) => setEffectiveAt(e.target.value)} />
          </label>
          <label className="text-sm font-medium text-[#42504a]">Reason (for audit)
            <input required minLength={10} maxLength={1000} className="mt-1 block w-full rounded-lg border border-[#d3dad7] bg-white p-2.5 text-[#17201c]" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="At least 10 characters" />
          </label>
        </div>
        <button type="submit" disabled={busy || !canSchedule} className="rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? "Saving…" : "Schedule change"}
        </button>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </form>

      {policies && policies.length > 0 && (
        <details className="mt-5 border-t border-[#e5eae7] pt-4">
          <summary className="cursor-pointer text-sm font-bold text-[#17201c]">Change history ({policies.length})</summary>
          <ul className="mt-3 space-y-2">
            {policies.map((policy) => {
              const isFuture = new Date(policy.effectiveAt).getTime() > now
              let historyStatus = "Past"
              if (policy.cancelledAt) historyStatus = "Cancelled"
              else if (isFuture) historyStatus = "Scheduled"
              else if (policy.id === active?.id) historyStatus = "Active"
              return (
                <li key={policy.id} className="rounded-lg border border-[#e5eae7] p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#17201c]">{ROUTE_LABELS[policy.mode]}</span>
                    <span className="text-[#68716d]">{new Date(policy.effectiveAt).toLocaleString()}</span>
                    <span className="ml-auto rounded-full bg-[#f0f2f1] px-2 py-1 text-xs">{historyStatus}</span>
                  </div>
                  <p className="mt-1 text-[#68716d]">{policy.actor} · {policy.reason}</p>
                  {policy.cancelledAt && <p className="mt-1 text-[#68716d]">Cancelled by {policy.cancelledBy}: {policy.cancelReason}</p>}
                  {!policy.cancelledAt && isFuture && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <input aria-label="Cancellation reason" minLength={10} maxLength={1000} className="min-w-60 flex-1 rounded-lg border border-[#d3dad7] p-2" placeholder="Why cancel? (at least 10 characters)" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
                      <button type="button" disabled={busy || cancelReason.trim().length < 10} className="rounded-lg border px-3 py-2 disabled:opacity-50" onClick={() => void submit(`/${encodeURIComponent(policy.id)}/cancel`, { reason: cancelReason })}>Cancel change</button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </details>
      )}
    </section>
  )
}
