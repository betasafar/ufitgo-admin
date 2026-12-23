"use client"

import { useCallback, useEffect, useState } from "react"
import { CheckCircle2, CircleAlert, Loader2 } from "lucide-react"
import { useAdminSession } from "@/components/auth/session-provider"

type Rail = { ready: boolean; reason: string | null }
export type Readiness = {
  mode: "DIRECT_BANK" | "IN_APP_WALLET" | "MANUAL" | null
  ready: boolean
  reason: string | null
  rails: { manual: Rail; wallet: Rail; directBank: Rail }
}

const MODE_LABEL = { DIRECT_BANK: "Direct bank (Paystack)", IN_APP_WALLET: "Operator wallet", MANUAL: "Manual admin payout" } as const
const RAILS: Array<{ key: keyof Readiness["rails"]; mode: NonNullable<Readiness["mode"]>; label: string }> = [
  { key: "manual", mode: "MANUAL", label: "Manual admin payout" },
  { key: "wallet", mode: "IN_APP_WALLET", label: "Operator wallet" },
  { key: "directBank", mode: "DIRECT_BANK", label: "Direct bank (Paystack settlement account)" },
]

export async function fetchReadiness(operatorId: string | number): Promise<Readiness | null> {
  try {
    const response = await fetch(`/api/admin/settlement-readiness/operators/${operatorId}`, { cache: "no-store" })
    const payload = await response.json().catch(() => null)
    return response.ok ? ((payload?.data ?? payload) as Readiness) : null
  } catch {
    return null
  }
}

/** Whether this partner can be paid under each payout routing, with the routing in force highlighted. */
export function OperatorPaymentReadiness({ operatorId }: { operatorId: string }) {
  const { can } = useAdminSession()
  const [readiness, setReadiness] = useState<Readiness | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")

  const load = useCallback(async () => {
    const result = await fetchReadiness(operatorId)
    setReadiness(result)
    setFailed(!result)
  }, [operatorId])
  useEffect(() => { void load() }, [load])

  async function createSubaccount() {
    setBusy(true)
    setMessage("")
    try {
      const response = await fetch(`/api/admin/settlement-readiness/operators/${operatorId}/paystack-subaccount`, { method: "POST" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Could not create the settlement account.")
      const result = (payload?.data ?? payload)?.result
      setMessage(result?.status === "active" ? "Paystack settlement account is ready." : result?.message || "Done.")
      await load()
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not create the settlement account.")
    } finally {
      setBusy(false)
    }
  }

  const canCreate = can(["settlements.manage"]) && readiness && !readiness.rails.directBank.ready && readiness.rails.manual.ready

  return (
    <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
      <h3 className="font-brand text-xl font-bold text-[#17201c]">Payment readiness</h3>
      <p className="mt-1 text-sm text-[#68716d]">Whether this partner can be paid under each payout routing. Only the routing currently in force decides whether a package can go live.</p>
      {!readiness && !failed && <p className="mt-4 inline-flex items-center gap-2 text-sm text-[#68716d]"><Loader2 className="size-4 animate-spin" /> Loading…</p>}
      {failed && <p className="mt-4 text-sm text-[#68716d]">Readiness could not be loaded right now.</p>}
      {readiness && (
        <>
          <p className={`mt-4 rounded-lg p-3 text-sm font-semibold ${readiness.ready ? "bg-[#eaf9f3] text-[#0c6b50]" : "bg-[#fff8e6] text-[#8a6116]"}`}>
            {readiness.ready
              ? `${readiness.mode ? `Current routing: ${MODE_LABEL[readiness.mode]}. ` : ""}This partner is ready, so approved packages can go live.`
              : readiness.reason}
          </p>
          <ul className="mt-4 divide-y divide-[#edf1ef] rounded-xl border border-[#edf1ef]">
            {RAILS.map((rail) => {
              const state = readiness.rails[rail.key]
              return (
                <li key={rail.key} className={`flex items-start gap-3 p-3 text-sm ${readiness.mode === rail.mode ? "bg-[#f3faf7]" : ""}`}>
                  {state.ready ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#0d7d5f]" /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-[#c27b00]" />}
                  <span>
                    <span className="font-bold text-[#17201c]">{rail.label}</span>
                    {readiness.mode === rail.mode && <span className="ml-2 rounded-full bg-[#0d7d5f] px-2 py-0.5 text-[10px] font-bold uppercase text-white">In use</span>}
                    <span className="block text-xs text-[#68716d]">{state.ready ? "Ready" : state.reason}</span>
                  </span>
                </li>
              )
            })}
          </ul>
          {canCreate && (
            <div className="mt-4">
              <button type="button" disabled={busy} onClick={() => void createSubaccount()} className="inline-flex items-center gap-2 rounded-lg border border-[#0d7d5f] bg-[#eaf9f3] px-4 py-2 text-sm font-bold text-[#0d7d5f] disabled:opacity-50">
                {busy && <Loader2 className="size-4 animate-spin" />} Create Paystack settlement account
              </button>
              <p className="mt-1 text-xs text-[#68716d]">Made from the approved payout account. It does not change how payments are routed today.</p>
            </div>
          )}
          {message && <p role="status" className="mt-3 text-sm font-semibold text-[#32443d]">{message}</p>}
        </>
      )}
    </section>
  )
}
