"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { CheckCircle2, Loader2, TriangleAlert } from "lucide-react"

type NotReady = { operatorId: number; companyName: string | null; reason: string; canPrepare: boolean }
type Summary = {
  currentMode: "DIRECT_BANK" | "IN_APP_WALLET" | "MANUAL" | null
  modeError: string | null
  automaticCreation: boolean
  totalApproved: number
  directBankReady: number
  notReady: NotReady[]
}
type PrepareResult = { attempted: number; results: Array<{ operatorId: number; status: string; message?: string }>; moreMayRemain: boolean }

const MODE_LABEL = { DIRECT_BANK: "Direct bank", IN_APP_WALLET: "Operator wallet", MANUAL: "Manual admin payout" } as const

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`/api/admin/settlement-readiness${path}`, { cache: "no-store", ...init })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const message = payload?.details?.message || payload?.message
    throw new Error(Array.isArray(message) ? message.join(" ") : message || `Request failed (HTTP ${response.status})`)
  }
  return payload?.data ?? payload
}

export function DirectBankPreparationPanel() {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState<PrepareResult | null>(null)

  const load = useCallback(async () => {
    try {
      setSummary(await request("/summary"))
      setError("")
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load readiness.")
    }
  }, [])
  useEffect(() => { void load() }, [load])

  async function prepare() {
    setBusy(true)
    setError("")
    try {
      setLast(await request("/prepare", { method: "POST" }))
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to create settlement accounts.")
    } finally {
      setBusy(false)
    }
  }

  const preparable = summary?.notReady.filter((row) => row.canPrepare).length ?? 0
  const allReady = summary ? summary.notReady.length === 0 : false

  return (
    <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm sm:p-6">
      <p className="text-xs font-bold uppercase tracking-wider text-[#07845f]">Before switching to Direct bank</p>
      <h2 className="mt-1 font-brand text-lg font-bold text-[#17201c]">Paystack settlement accounts</h2>
      <p className="mt-1 max-w-3xl text-sm text-[#68716d]">
        Direct bank routing sends each payment straight to a partner through a Paystack settlement account. It is created from the partner&apos;s <strong>approved</strong> payout account,
        so it can already exist while another routing is in use. Switching to Direct bank is only safe once every approved partner shows as ready here.
      </p>

      {error && <p role="alert" className="mt-4 rounded-lg bg-[#fff0ee] p-3 text-sm font-semibold text-[#a43229]">{error}</p>}
      {!summary && !error && <p className="mt-4 inline-flex items-center gap-2 text-sm text-[#68716d]"><Loader2 className="size-4 animate-spin" /> Loading…</p>}

      {summary && (
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Current routing</p>
              <p className="mt-1 text-sm font-bold text-[#17201c]">{summary.currentMode ? MODE_LABEL[summary.currentMode] : "Could not be read"}</p>
            </div>
            <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Ready for Direct bank</p>
              <p className="mt-1 text-sm font-bold text-[#17201c]">{summary.directBankReady} of {summary.totalApproved} approved partners</p>
            </div>
            <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Automatic creation</p>
              <p className="mt-1 text-sm font-bold text-[#17201c]">{summary.automaticCreation ? "On" : "Off"}</p>
              <p className="mt-0.5 text-xs text-[#68716d]">{summary.automaticCreation ? "New approvals are set up in the background." : "Use the button below, or set OPERATOR_PAYSTACK_SUBACCOUNT_AUTOPROVISION=true."}</p>
            </div>
          </div>

          {allReady ? (
            <p className="flex items-center gap-2 rounded-lg bg-[#eaf9f3] p-3 text-sm font-semibold text-[#0c6b50]"><CheckCircle2 className="size-4" /> Every approved partner is ready. Direct bank routing can be switched on safely.</p>
          ) : (
            <div className="space-y-3">
              <p className="flex items-center gap-2 rounded-lg bg-[#fff8e6] p-3 text-sm font-semibold text-[#8a6116]"><TriangleAlert className="size-4 shrink-0" /> {summary.notReady.length} partner{summary.notReady.length === 1 ? "" : "s"} could not be paid through Direct bank yet. Payments to them would fail if you switched now.</p>
              <ul className="divide-y divide-[#edf1ef] rounded-xl border border-[#edf1ef]">
                {summary.notReady.map((row) => (
                  <li key={row.operatorId} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                    <span><Link href={`/dashboard/operators/${row.operatorId}?tab=payout`} className="font-bold text-[#0d7d5f] hover:underline">{row.companyName || `Partner ${row.operatorId}`}</Link> <span className="text-[#68716d]">— {row.reason}</span></span>
                  </li>
                ))}
              </ul>
              <button type="button" disabled={busy || preparable === 0} onClick={() => void prepare()} className="inline-flex items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                {busy && <Loader2 className="size-4 animate-spin" />} Create settlement accounts now
              </button>
              {preparable === 0 && <p className="text-xs text-[#68716d]">The remaining partners need an approved payout account first (see each partner&apos;s Payout account tab).</p>}
            </div>
          )}

          {last && (
            <div role="status" className="rounded-lg bg-[#f3faf7] p-3 text-sm text-[#0c6b50]">
              Tried {last.attempted} partner{last.attempted === 1 ? "" : "s"}: {last.results.filter((r) => r.status === "active").length} created,
              {" "}{last.results.filter((r) => r.status === "waiting").length} waiting for the 24-hour account hold,
              {" "}{last.results.filter((r) => r.status === "failed").length} failed.
              {last.moreMayRemain ? " More may remain: run it again." : ""}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
