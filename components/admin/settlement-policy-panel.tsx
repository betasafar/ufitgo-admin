"use client"

import { useCallback, useEffect, useState } from "react"

type Policy = {
  id: string
  mode: "DIRECT_BANK" | "IN_APP_WALLET"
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
}

function isReadiness(value: unknown): value is Readiness {
  if (typeof value !== "object" || value === null) return false
  const candidate = value as Record<string, unknown>
  if (typeof candidate.centralPolicyEnabled !== "boolean") return false
  if (typeof candidate.wallet !== "object" || candidate.wallet === null) return false
  if (typeof candidate.directBank !== "object" || candidate.directBank === null) return false
  const wallet = candidate.wallet as Record<string, unknown>
  const directBank = candidate.directBank as Record<string, unknown>
  return typeof wallet.ready === "boolean" &&
    typeof wallet.creditWorkerEnabled === "boolean" &&
    typeof wallet.idempotencyVerified === "boolean" &&
    typeof directBank.ready === "boolean"
}

export function SettlementPolicyPanel() {
  const [policies, setPolicies] = useState<Policy[]>([])
  const [readiness, setReadiness] = useState<Readiness | null>(null)
  const [mode, setMode] = useState<Policy["mode"]>("IN_APP_WALLET")
  const [effectiveAt, setEffectiveAt] = useState("")
  const [reason, setReason] = useState("")
  const [cancelReason, setCancelReason] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [policyResponse, readinessResponse] = await Promise.all([
      fetch("/api/admin/settlement-policy", { cache: "no-store" }),
      fetch("/api/admin/settlement-policy/readiness", { cache: "no-store" }),
    ])
    if (!policyResponse.ok || !readinessResponse.ok) {
      throw new Error("Unable to load settlement policy status")
    }
    const [policyData, readinessData]: [unknown, unknown] = await Promise.all([
      policyResponse.json(),
      readinessResponse.json(),
    ])
    if (!Array.isArray(policyData)) throw new Error("Invalid settlement policy response")
    if (!isReadiness(readinessData)) {
      throw new Error("Invalid settlement readiness response")
    }
    setPolicies(policyData as Policy[])
    setReadiness(readinessData)
  }, [])

  useEffect(() => { void load().catch((err: Error) => setError(err.message)) }, [load])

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
      if (!response.ok) throw new Error(Array.isArray(data.message) ? data.message.join(" ") : data.message || "Policy update failed")
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Policy update failed")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[#dbe2de] bg-white p-5">
      <div>
        <h2 className="font-brand text-lg font-bold">Operator settlement policy</h2>
        <p className="mt-1 text-sm text-[#68716d]">
          Applies to new payments only. A central policy takes precedence over individual operator settings.
          Checkout payment methods are configured separately. Each payment records its selected mode and policy version;
          wallet withdrawals remain disabled until separately verified.
        </p>
      </div>
      {readiness && (
        <div className="grid gap-2 rounded-lg bg-[#f6f8f7] p-3 text-sm md:grid-cols-3">
          <p>Central policy: <strong>{readiness.centralPolicyEnabled ? "Enabled" : "Disabled"}</strong></p>
          <p>Operator wallet: <strong>{readiness.wallet.ready ? "Ready" : "Not ready"}</strong></p>
          <p>Direct bank: <strong>{readiness.directBank.ready ? "Ready" : "Not ready"}</strong></p>
          {!readiness.wallet.ready && (
            <p className="text-[#68716d] md:col-span-3">
              Wallet mode requires the credit worker and idempotent wallet credits to be enabled and verified.
            </p>
          )}
          {!readiness.directBank.ready && (
            <p className="text-[#68716d] md:col-span-3">
              Direct-bank mode requires settlement routing to be verified before it can be scheduled.
            </p>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => {
        event.preventDefault()
        const time = new Date(effectiveAt)
        if (!effectiveAt || !Number.isFinite(time.getTime()) || time.getTime() < Date.now() + 300000) {
          setError("Choose an effective date and time at least five minutes ahead.")
          return
        }
        void submit("", { mode, effectiveAt: time.toISOString(), reason })
      }}>
        <label className="text-sm">Settlement model
          <select className="mt-1 block w-full rounded border p-2" value={mode} onChange={(e) => setMode(e.target.value as Policy["mode"])}>
            <option value="IN_APP_WALLET">Operator wallet</option>
            <option value="DIRECT_BANK">Direct bank</option>
          </select>
        </label>
        <label className="text-sm">Effective date and time (your local time)
          <input required type="datetime-local" className="mt-1 block w-full rounded border p-2" value={effectiveAt} onChange={(e) => setEffectiveAt(e.target.value)} />
        </label>
        <label className="text-sm md:col-span-2">Reason (at least 10 characters)
          <input required minLength={10} maxLength={1000} className="mt-1 block w-full rounded border p-2" value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <button disabled={busy} className="w-fit rounded bg-[#07845f] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Schedule policy</button>
      </form>
      <div className="space-y-2">
        <h3 className="font-bold">Policy history and scheduled changes</h3>
        {policies.length === 0 && <p className="text-sm text-[#68716d]">No central policy. Individual operator settings remain in effect.</p>}
        {policies.map((policy) => (
          <div key={policy.id} className="rounded border p-3 text-sm">
            <strong>{policy.mode === "IN_APP_WALLET" ? "Operator wallet" : "Direct bank"}</strong>
            {" · "}{new Date(policy.effectiveAt).toLocaleString()}
            {" · "}{policy.cancelledAt ? "Cancelled" : new Date(policy.effectiveAt).getTime() > Date.now() ? "Scheduled" : "Effective or superseded"}
            <p>By {policy.actor}: {policy.reason}</p>
            {policy.cancelledAt && <p>Cancelled by {policy.cancelledBy}: {policy.cancelReason}</p>}
            {!policy.cancelledAt && new Date(policy.effectiveAt).getTime() > Date.now() && (
              <div className="mt-2 flex gap-2">
                <input aria-label="Cancellation reason" minLength={10} maxLength={1000} className="rounded border p-2" placeholder="Cancellation reason" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
                <button type="button" disabled={busy || cancelReason.trim().length < 10} className="rounded border px-3 disabled:opacity-50" onClick={() => void submit(`/${encodeURIComponent(policy.id)}/cancel`, { reason: cancelReason })}>Cancel scheduled change</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
