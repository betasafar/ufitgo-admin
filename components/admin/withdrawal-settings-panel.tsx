"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"

type WithdrawalSettings = {
  withdrawalsEnabled: boolean
  minimumNgn: number
  payoutProvider: "providus" | "paystack"
  initiationMode: "operator" | "manual"
}

const INITIATION_LABELS: Record<WithdrawalSettings["initiationMode"], string> = {
  operator: "Operator",
  manual: "Admin (manual)",
}

const MIN_NGN = 100
const MAX_NGN = 1000000

// Mirrors the tiers in the operator API (withdrawal-fee.ts). Paystack sets these prices.
const FEE_TIERS: { range: string; fee: string }[] = [
  { range: "Up to NGN 5,000", fee: "NGN 10" },
  { range: "NGN 5,001 to NGN 9,999", fee: "NGN 25" },
  { range: "NGN 10,000 to NGN 50,000", fee: "NGN 75 (NGN 25 transfer + NGN 50 levy)" },
  { range: "Above NGN 50,000", fee: "NGN 100 (NGN 50 transfer + NGN 50 levy)" },
]

function isSettings(value: unknown): value is WithdrawalSettings {
  if (typeof value !== "object" || value === null) return false
  const candidate = value as Record<string, unknown>
  return typeof candidate.withdrawalsEnabled === "boolean" &&
    typeof candidate.minimumNgn === "number" &&
    (candidate.payoutProvider === "providus" || candidate.payoutProvider === "paystack") &&
    (candidate.initiationMode === "operator" || candidate.initiationMode === "manual")
}

export function WithdrawalSettingsPanel() {
  const [settings, setSettings] = useState<WithdrawalSettings | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [minimum, setMinimum] = useState("5000")
  const [provider, setProvider] = useState<WithdrawalSettings["payoutProvider"]>("providus")
  const [initiationMode, setInitiationMode] = useState<WithdrawalSettings["initiationMode"]>("operator")
  const [reason, setReason] = useState("")
  const [loadError, setLoadError] = useState("")
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)

  const applySettings = useCallback((next: WithdrawalSettings) => {
    setSettings(next)
    setEnabled(next.withdrawalsEnabled)
    setMinimum(String(next.minimumNgn))
    setProvider(next.payoutProvider)
    setInitiationMode(next.initiationMode)
  }, [])

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/withdrawal-settings", { cache: "no-store" })
      if (!response.ok) throw new Error(`Could not load withdrawal settings (HTTP ${response.status}).`)
      const data: unknown = await response.json()
      if (!isSettings(data)) throw new Error("The withdrawal settings response was invalid.")
      applySettings(data)
      setLoadError("")
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load withdrawal settings.")
    }
  }, [applySettings])

  useEffect(() => { void load() }, [load])

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    setMessage("")
    const amount = Number(minimum)
    if (!Number.isInteger(amount) || amount < MIN_NGN || amount > MAX_NGN) {
      setError(`The minimum must be a whole number between ${MIN_NGN.toLocaleString()} and ${MAX_NGN.toLocaleString()} NGN.`)
      return
    }
    if (reason.trim().length < 10) {
      setError("Enter an audit reason of at least 10 characters.")
      return
    }
    setBusy(true)
    try {
      const response = await fetch("/api/admin/withdrawal-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ withdrawalsEnabled: enabled, minimumNgn: amount, payoutProvider: provider, initiationMode, reason }),
      })
      const data: unknown = await response.json()
      if (!response.ok) {
        const text = typeof data === "object" && data !== null && "message" in data
          ? (data as { message?: string | string[] }).message
          : undefined
        throw new Error(Array.isArray(text) ? text.join(" ") : text || "Could not save withdrawal settings.")
      }
      if (!isSettings(data)) throw new Error("The withdrawal settings response was invalid.")
      applySettings(data)
      setReason("")
      setMessage("Withdrawal settings saved.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save withdrawal settings.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm sm:p-6">
      <p className="text-xs font-bold uppercase tracking-wider text-[#07845f]">Step 2</p>
      <h2 className="mt-1 font-brand text-lg font-bold text-[#17201c]">How operators cash out their wallet</h2>
      <p className="mt-1 text-sm text-[#68716d]">Only matters when operators are paid into their in-app wallet.</p>

      {loadError && <p role="alert" className="mt-3 text-sm text-red-700">{loadError}</p>}

      <dl className="mt-4 grid gap-2 rounded-xl border border-[#e5eae7] bg-[#f7faf8] p-4 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-[#68716d]">Withdrawals</dt>
          <dd className="mt-1">
            <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${settings?.withdrawalsEnabled ? "bg-[#eaf7f1] text-[#08734f]" : "bg-[#fff4df] text-[#8b5a00]"}`}>
              {settings ? (settings.withdrawalsEnabled && "On") || "Off" : "Checking"}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#68716d]">Minimum</dt>
          <dd className="mt-1 font-bold text-[#17201c]">{settings ? `NGN ${settings.minimumNgn.toLocaleString()}` : "…"}</dd>
        </div>
        <div>
          <dt className="text-xs text-[#68716d]">Provider</dt>
          <dd className="mt-1 font-bold capitalize text-[#17201c]">{settings?.payoutProvider ?? "…"}</dd>
        </div>
        <div>
          <dt className="text-xs text-[#68716d]">Who starts a withdrawal</dt>
          <dd className="mt-1 font-bold text-[#17201c]">{settings ? INITIATION_LABELS[settings.initiationMode] : "…"}</dd>
        </div>
      </dl>

      <form className="mt-5 space-y-4" onSubmit={save}>
        <label className="flex items-center gap-2 text-sm font-medium text-[#42504a]">
          <input type="checkbox" className="h-4 w-4" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Allow operators to withdraw from their wallet
        </label>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-sm font-medium text-[#42504a]">Minimum (NGN)
            <input
              required
              type="number"
              inputMode="numeric"
              min={MIN_NGN}
              max={MAX_NGN}
              step={1}
              className="mt-1 block w-full rounded-lg border border-[#d3dad7] bg-white p-2.5 text-[#17201c]"
              value={minimum}
              onChange={(e) => setMinimum(e.target.value)}
            />
          </label>
          <label className="text-sm font-medium text-[#42504a]">Provider
            <select
              className="mt-1 block w-full rounded-lg border border-[#d3dad7] bg-white p-2.5 text-[#17201c]"
              value={provider}
              onChange={(e) => setProvider(e.target.value === "paystack" ? "paystack" : "providus")}
            >
              <option value="paystack">Paystack</option>
              <option value="providus">Providus (not available yet)</option>
            </select>
          </label>
          <label className="text-sm font-medium text-[#42504a]">Who starts a withdrawal
            <select
              className="mt-1 block w-full rounded-lg border border-[#d3dad7] bg-white p-2.5 text-[#17201c]"
              value={initiationMode}
              onChange={(e) => setInitiationMode(e.target.value === "manual" ? "manual" : "operator")}
            >
              <option value="operator">Operator</option>
              <option value="manual">Admin only (manual)</option>
            </select>
          </label>
        </div>

        {provider === "providus" && (
          <p className="rounded-lg bg-[#fff4df] px-3 py-2 text-sm text-[#8b5a00]">
            Providus isn&apos;t live for withdrawals yet, so new withdrawals will be blocked. Pending Paystack transfers are not rerouted.
          </p>
        )}
        {initiationMode === "manual" && (
          <p className="rounded-lg bg-[#fff4df] px-3 py-2 text-sm text-[#8b5a00]">
            Operators can&apos;t withdraw. New operator shares go to the{" "}
            <Link href="/dashboard/payout-queue" className="font-semibold underline">manual payout queue</Link>
            ; approving there does not send money yet. Payments already in flight finish on their original route.
          </p>
        )}

        <details className="rounded-lg border border-[#e5eae7] p-3 text-sm">
          <summary className="cursor-pointer font-semibold text-[#17201c]">Paystack transfer fees (added on top of the amount)</summary>
          <table className="mt-2 w-full text-left text-[#17201c]">
            <tbody>
              {FEE_TIERS.map((tier) => (
                <tr key={tier.range} className="border-t border-[#e5eae7]">
                  <td className="py-1.5 pr-3">{tier.range}</td>
                  <td className="py-1.5 font-bold">{tier.fee}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>

        <label className="block text-sm font-medium text-[#42504a]">Reason (for audit)
          <input
            required
            minLength={10}
            maxLength={1000}
            className="mt-1 block w-full rounded-lg border border-[#d3dad7] bg-white p-2.5 text-[#17201c]"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="At least 10 characters"
          />
        </label>
        <button type="submit" disabled={busy || !settings} className="rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? "Saving…" : "Save withdrawal settings"}
        </button>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {message && <p role="status" className="text-sm text-[#08734f]">{message}</p>}
      </form>
    </section>
  )
}
