"use client"

import { useCallback, useEffect, useState } from "react"
import { Loader2, Receipt } from "lucide-react"

type Group = {
  feeBearer: string
  payments: number
  chargedToCustomers: number
  paystackFees: number
  difference: number
  paymentsWhereFeeExceededCharge: number
}
type Report = { from: string; to: string; totals: Omit<Group, "feeBearer">; groups: Group[] }

const BEARER_LABELS: Record<string, string> = {
  CUSTOMER: "Customer pays the fee",
  OPERATOR: "Operator pays the fee",
  PLATFORM: "UfitGo pays the fee",
  UNSPECIFIED: "Older payments (no fee policy)",
}

const naira = (amount: number) =>
  `${amount < 0 ? "−" : ""}₦${Math.abs(amount).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const isoDate = (date: Date) => date.toISOString().slice(0, 10)

/** Card fees charged vs Paystack's actual fees, and the Paystack split settlement check. */
export function PaystackFeesPanel() {
  const [from, setFrom] = useState(() => isoDate(new Date(Date.now() - 30 * 86_400_000)))
  const [to, setTo] = useState(() => isoDate(new Date()))
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [checking, setChecking] = useState(false)
  const [checkResult, setCheckResult] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const query = new URLSearchParams({ from, to })
      const response = await fetch(`/api/admin/settlement-policy/card-fee-report?${query}`, { cache: "no-store" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || `Could not load the fee report (HTTP ${response.status}).`)
      setReport(payload)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the fee report.")
    } finally {
      setLoading(false)
    }
  }, [from, to])
  useEffect(() => { void load() }, [load])

  async function checkSettlements() {
    setChecking(true)
    setCheckResult("")
    try {
      const response = await fetch("/api/admin/settlement-policy/split-settlements/check", { method: "POST" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "The settlement check failed.")
      setCheckResult(`${payload.settled} payment(s) confirmed as settled by Paystack. ${payload.overdue} overdue; see Alerts for details.`)
    } catch (err) {
      setCheckResult(err instanceof Error ? err.message : "The settlement check failed.")
    } finally {
      setChecking(false)
    }
  }

  return (
    <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm sm:p-6">
      <h2 className="flex items-center gap-2 font-brand text-lg font-bold text-[#17201c]">
        <Receipt className="size-5 text-[#07845f]" /> Paystack fees and split settlements
      </h2>
      <p className="mt-1 text-sm text-[#68716d]">
        Compares the card fee charged on each payment with the fee Paystack actually deducted. A negative difference means
        UfitGo or the operator absorbed part of the fee.
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-3 text-sm">
        <label className="font-semibold text-[#42504a]">From
          <input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)}
            className="mt-1 block rounded-lg border border-[#cbd5d0] px-3 py-2" />
        </label>
        <label className="font-semibold text-[#42504a]">To
          <input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)}
            className="mt-1 block rounded-lg border border-[#cbd5d0] px-3 py-2" />
        </label>
        {loading ? <Loader2 className="mb-2 size-4 animate-spin text-[#0d7d5f]" /> : null}
      </div>

      {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
      {report ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">
              <tr>
                <th className="py-2">Who pays the fee</th>
                <th className="py-2 text-right">Payments</th>
                <th className="py-2 text-right">Charged to customers</th>
                <th className="py-2 text-right">Paystack fees</th>
                <th className="py-2 text-right">Difference</th>
                <th className="py-2 text-right">Fee above charge</th>
              </tr>
            </thead>
            <tbody>
              {report.groups.map((group) => (
                <tr key={group.feeBearer} className="border-t border-[#edf1ef]">
                  <td className="py-2 font-semibold text-[#17201c]">{BEARER_LABELS[group.feeBearer] || group.feeBearer}</td>
                  <td className="py-2 text-right">{group.payments}</td>
                  <td className="py-2 text-right">{naira(group.chargedToCustomers)}</td>
                  <td className="py-2 text-right">{naira(group.paystackFees)}</td>
                  <td className={`py-2 text-right font-semibold ${group.difference < 0 ? "text-[#a43229]" : "text-[#08734f]"}`}>{naira(group.difference)}</td>
                  <td className="py-2 text-right">{group.paymentsWhereFeeExceededCharge}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-[#dbe2de] font-bold text-[#17201c]">
                <td className="py-2">Total</td>
                <td className="py-2 text-right">{report.totals.payments}</td>
                <td className="py-2 text-right">{naira(report.totals.chargedToCustomers)}</td>
                <td className="py-2 text-right">{naira(report.totals.paystackFees)}</td>
                <td className={`py-2 text-right ${report.totals.difference < 0 ? "text-[#a43229]" : "text-[#08734f]"}`}>{naira(report.totals.difference)}</td>
                <td className="py-2 text-right">{report.totals.paymentsWhereFeeExceededCharge}</td>
              </tr>
            </tbody>
          </table>
          {report.groups.length === 0 ? <p className="mt-3 text-sm text-[#68716d]">No completed payments in this period.</p> : null}
        </div>
      ) : null}

      <div className="mt-6 border-t border-[#edf1ef] pt-4">
        <p className="text-sm text-[#68716d]">
          Card payments split to an operator&apos;s Paystack sub-account are paid to the operator by Paystack. They are checked
          against Paystack&apos;s settlements every 3 hours and marked settled once paid; one still unsettled after 3 business
          days raises an alert.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" disabled={checking} onClick={() => void checkSettlements()}
            className="rounded-lg border border-[#0d7d5f] bg-[#eaf9f3] px-3 py-2 text-sm font-bold text-[#0d7d5f] disabled:opacity-50">
            {checking ? "Checking…" : "Check split settlements now"}
          </button>
          {checkResult ? <p role="status" className="text-sm text-[#42504a]">{checkResult}</p> : null}
        </div>
      </div>
    </section>
  )
}
