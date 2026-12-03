"use client"

import { useCallback, useEffect, useState } from "react"

type WithdrawalSettings = {
  withdrawalsEnabled: boolean
  minimumNgn: number
  feeNgn: number
}

const MIN_NGN = 100
const MAX_NGN = 1000000
const MIN_FEE_NGN = 0
const MAX_FEE_NGN = 5000

function isSettings(value: unknown): value is WithdrawalSettings {
  if (typeof value !== "object" || value === null) return false
  const candidate = value as Record<string, unknown>
  return typeof candidate.withdrawalsEnabled === "boolean" &&
    typeof candidate.minimumNgn === "number" &&
    typeof candidate.feeNgn === "number"
}

export function WithdrawalSettingsPanel() {
  const [settings, setSettings] = useState<WithdrawalSettings | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [minimum, setMinimum] = useState("5000")
  const [fee, setFee] = useState("50")
  const [reason, setReason] = useState("")
  const [loadError, setLoadError] = useState("")
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)

  const applySettings = useCallback((next: WithdrawalSettings) => {
    setSettings(next)
    setEnabled(next.withdrawalsEnabled)
    setMinimum(String(next.minimumNgn))
    setFee(String(next.feeNgn))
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
    const feeAmount = Number(fee)
    if (!Number.isInteger(feeAmount) || feeAmount < MIN_FEE_NGN || feeAmount > MAX_FEE_NGN) {
      setError(`The transfer fee must be a whole number between ${MIN_FEE_NGN} and ${MAX_FEE_NGN.toLocaleString()} NGN.`)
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
        body: JSON.stringify({ withdrawalsEnabled: enabled, minimumNgn: amount, feeNgn: feeAmount, reason }),
      })
      const data: unknown = await response.json()
      if (!response.ok) {
        const text = typeof data === "object" && data !== null && "message" in data
          ? (data as { message?: string | string[] }).message
          : undefined
        throw new Error(Array.isArray(text) ? text.join(" ") : text || "Could not save withdrawal settings.")
      }
      if (isSettings(data)) applySettings(data)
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
      <h2 className="font-brand text-lg font-bold text-[#17201c]">Operator withdrawals</h2>
      <p className="mt-1 text-sm text-[#68716d]">
        Controls whether operators can withdraw from their in-app wallet, and the lowest amount they can request. Withdrawals stay off until enabled here.
      </p>

      {loadError && <p role="alert" className="mt-3 text-sm text-red-700">{loadError}</p>}

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-[#e5eae7] p-3">
          <p className="text-xs text-[#68716d]">Withdrawals</p>
          <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${settings?.withdrawalsEnabled ? "bg-[#eaf7f1] text-[#08734f]" : "bg-[#fff4df] text-[#8b5a00]"}`}>
            {settings ? settings.withdrawalsEnabled ? "Enabled" : "Disabled" : "Checking"}
          </span>
        </div>
        <div className="rounded-lg border border-[#e5eae7] p-3">
          <p className="text-xs text-[#68716d]">Minimum withdrawal</p>
          <p className="mt-1 text-sm font-bold text-[#17201c]">
            {settings ? `NGN ${settings.minimumNgn.toLocaleString()}` : "Checking"}
          </p>
        </div>
        <div className="rounded-lg border border-[#e5eae7] p-3">
          <p className="text-xs text-[#68716d]">Transfer fee (charged on top)</p>
          <p className="mt-1 text-sm font-bold text-[#17201c]">
            {settings ? `NGN ${settings.feeNgn.toLocaleString()}` : "Checking"}
          </p>
        </div>
      </div>

      <form className="mt-4 grid gap-3 md:grid-cols-2" onSubmit={save}>
        <label className="flex items-center gap-2 text-sm font-medium text-[#42504a] md:col-span-2">
          <input type="checkbox" className="h-4 w-4" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Allow operators to withdraw from their wallet
        </label>
        <label className="text-sm font-medium text-[#42504a]">Minimum withdrawal (NGN)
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
        <label className="text-sm font-medium text-[#42504a]">Transfer fee charged on top of each withdrawal (NGN)
          <input
            required
            type="number"
            inputMode="numeric"
            min={MIN_FEE_NGN}
            max={MAX_FEE_NGN}
            step={1}
            className="mt-1 block w-full rounded-lg border border-[#d3dad7] bg-white p-2.5 text-[#17201c]"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
          />
        </label>
        <label className="text-sm font-medium text-[#42504a] md:col-span-2">Audit reason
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
        <div className="md:col-span-2">
          <button disabled={busy || !settings} className="rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? "Saving…" : "Save withdrawal settings"}
          </button>
        </div>
      </form>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="mt-3 text-sm text-[#08734f]">{message}</p>}
    </section>
  )
}
