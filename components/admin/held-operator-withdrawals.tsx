"use client"

import { useCallback, useEffect, useState } from "react"
import { Loader2, ShieldAlert } from "lucide-react"
import { SettlementAccountProtectionGuide } from "@/components/admin/settlement-account-protection-guide"

type Withdrawal = {
  id: string
  operatorId: number
  amountKobo: string
  status: string
  holdReason: string | null
  providerReference: string | null
  createdAt: string
}

function naira(kobo: string) {
  const amount = Number(kobo) / 100
  return Number.isFinite(amount) ? `₦${amount.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "Invalid amount"
}

/** Operator withdrawals stopped by the settlement-account security check. */
export function HeldOperatorWithdrawals() {
  const [items, setItems] = useState<Withdrawal[] | null>(null)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/withdrawal-reviews/queue?held=true", { cache: "no-store" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || `Could not load held withdrawals (HTTP ${response.status}).`)
      const rows: Withdrawal[] = Array.isArray(payload?.items) ? payload.items : []
      setItems(rows.filter((row) => row.status === "review" && row.holdReason && !row.providerReference))
      setError("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load held withdrawals.")
    }
  }, [])
  useEffect(() => { void load() }, [load])

  async function release(item: Withdrawal) {
    setBusy(item.id)
    setError("")
    setNotice("")
    try {
      const response = await fetch(`/api/admin/withdrawal-reviews/${encodeURIComponent(item.id)}/release-hold`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: (reasons[item.id] || "").trim() }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        const message = payload?.message
        throw new Error(Array.isArray(message) ? message.join(" ") : message || "Could not release the withdrawal.")
      }
      setNotice(`${naira(item.amountKobo)} is back in operator ${item.operatorId}'s balance and the suspect account was retired. Ask them to add an account in their verified business name.`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not release the withdrawal.")
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-brand text-lg font-bold text-[#17201c]">
          <ShieldAlert className="size-5 text-[#a43229]" /> Withdrawals held by the security check
        </h2>
        <SettlementAccountProtectionGuide label="How this works" />
      </div>
      <p className="mt-1 text-sm text-[#68716d]">
        Before every operator withdrawal, the bank is asked whose account it is. These were stopped because the bank&apos;s
        answer did not match the business&apos;s verified name. Nothing was sent, and the operator&apos;s withdrawals are frozen until you act.
      </p>
      {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
      {notice ? <p role="status" className="mt-3 text-sm text-[#08734f]">{notice}</p> : null}
      {!items && !error ? <Loader2 className="mt-4 size-4 animate-spin text-[#0d7d5f]" /> : null}
      {items?.length === 0 ? <p className="mt-4 text-sm text-[#68716d]">No withdrawals are held. Every operator withdrawal matched its verified business.</p> : null}
      {items?.length ? (
        <div className="mt-4 space-y-3">
          {items.map((item) => {
            const reason = reasons[item.id] || ""
            return (
              <article key={item.id} className="rounded-lg border border-[#f4d0ca] bg-[#fff8f6] p-4 text-sm">
                <p className="font-bold text-[#17201c]">Operator {item.operatorId} · {naira(item.amountKobo)}</p>
                <p className="mt-1 text-[#a43229]">{item.holdReason}</p>
                <p className="mt-1 text-xs text-[#68716d]">Requested {new Date(item.createdAt).toLocaleString("en-NG")} · {item.id}</p>
                <p className="mt-3 text-xs text-[#4b5551]">
                  First call the operator on the phone or email from their original onboarding. Releasing returns the money to their
                  balance and retires the suspect account; they must then add an account in their verified business name.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <input
                    aria-label={`Release reason for withdrawal ${item.id}`}
                    value={reason}
                    onChange={(event) => setReasons((current) => ({ ...current, [item.id]: event.target.value }))}
                    placeholder="What you confirmed with the operator (at least 10 characters)"
                    className="min-w-[260px] flex-1 rounded-lg border border-[#cfe0d8] bg-white px-3 py-2"
                  />
                  <button
                    type="button"
                    disabled={busy !== null || reason.trim().length < 10}
                    onClick={() => void release(item)}
                    className="rounded-lg bg-[#08734f] px-3 py-2 font-bold text-white disabled:opacity-50"
                  >
                    Release and retire account
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      ) : null}
    </section>
  )
}
