"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { ArrowRightLeft, CheckCircle2, Database, History, Loader2, PauseCircle, PlayCircle, X } from "lucide-react"
import { TreasurySubnav } from "@/components/treasury/treasury-subnav"
import { ChangeRoutingDialog } from "@/components/treasury/bank-routing/change-routing-dialog"
import { PauseResumeDialog } from "@/components/treasury/bank-routing/pause-resume-dialog"
import { HistoryDialog } from "@/components/treasury/bank-routing/history-dialog"
import { BANKS, bankName, fetchRouting, isPaused, type BankId, type RoutingState } from "@/lib/bank-routing"
import { fetchCustomerBankAccounts, type BankAccount } from "@/lib/bank-accounts"

type Dialog = { kind: "change" } | { kind: "pause" } | { kind: "resume"; bank?: BankId } | { kind: "history" } | null

function formatDate(value?: string) {
  if (!value) return "-"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })
}

const button = {
  primary: "inline-flex h-10 items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50",
  secondary: "inline-flex h-10 items-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0] disabled:opacity-50",
}

export default function TreasuryProvidersPage() {
  const [routing, setRouting] = useState<RoutingState | null>(null)
  const [accounts, setAccounts] = useState<BankAccount[]>([])
  const [bankFilter, setBankFilter] = useState("all")
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [state, rows] = await Promise.all([fetchRouting(), fetchCustomerBankAccounts()])
      setRouting(state)
      setAccounts(rows)
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Unable to load the bank settings." })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function syncAccounts() {
    setSyncing(true)
    try {
      const rows = await fetchCustomerBankAccounts()
      setAccounts(rows)
      setMessage({ tone: "ok", text: `Synced ${rows.length} customer account${rows.length === 1 ? "" : "s"}.` })
    } finally {
      setSyncing(false)
    }
  }

  async function finished(text: string) {
    setDialog(null)
    setMessage({ tone: "ok", text })
    try { setRouting(await fetchRouting()) } catch { /* the saved change is already confirmed above */ }
  }

  const visible = useMemo(() => accounts.filter((account) => bankFilter === "all" || String(account.provider).toUpperCase() === bankFilter), [accounts, bankFilter])
  const pausedBanks = routing ? BANKS.filter((bank) => isPaused(routing, bank.id)) : []
  const roleOf = (id: BankId) => (!routing ? "" : routing.strategy === "round_robin" ? "Shared" : id === routing.primaryProvider ? "Primary" : id === routing.fallbackProvider ? "Backup" : "Not used")

  return (
    <div className="space-y-6 p-5 sm:p-8">
      <TreasurySubnav
        title="Customer account banks"
        subtitle="Which partner bank opens new customer virtual accounts."
        loading={loading}
        onRefresh={() => void load()}
      />

      {message && (
        <div role={message.tone === "error" ? "alert" : "status"} className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 text-sm font-semibold ${message.tone === "ok" ? "border-[#a9e6ca] bg-[#eaf9f0] text-[#13633c]" : "border-[#f1c4bd] bg-[#fff0ee] text-[#a83b31]"}`}>
          <span>{message.text}</span>
          <button type="button" aria-label="Dismiss message" onClick={() => setMessage(null)}><X className="size-4" /></button>
        </div>
      )}

      <section aria-label="Current routing" className="rounded-2xl border border-[#d7e2dc] bg-white p-6 shadow-[0_10px_30px_rgba(20,55,40,0.05)]">
        {!routing ? (
          <div className="flex items-center gap-2 text-sm text-[#63736b]">{loading ? <><Loader2 className="size-4 animate-spin" /> Loading…</> : "The current settings could not be loaded."}</div>
        ) : (
          <>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#07845f]">Right now</p>
            <p className="mt-2 max-w-3xl text-xl font-bold leading-8 text-[#17201c]">{routing.summary}</p>

            <ul className="mt-5 divide-y divide-[#e9efeb] rounded-xl border border-[#e3e9e6]">
              {BANKS.map((bank) => (
                <li key={bank.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="text-sm font-bold text-[#17201c]">{bank.name}</p>
                    <p className="text-xs text-[#63736b]">{roleOf(bank.id)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${isPaused(routing, bank.id) ? "bg-[#fdecea] text-[#a43229]" : "bg-[#eaf9f0] text-[#17633d]"}`}>
                      {isPaused(routing, bank.id) ? <PauseCircle className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
                      {isPaused(routing, bank.id) ? "Paused" : "Online"}
                    </span>
                    {isPaused(routing, bank.id) && <button type="button" onClick={() => setDialog({ kind: "resume", bank: bank.id })} className="text-sm font-bold text-[#0d7d5f] hover:underline">Resume…</button>}
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" onClick={() => setDialog({ kind: "change" })} className={button.primary}><ArrowRightLeft className="size-4" /> Change routing</button>
              <button type="button" onClick={() => setDialog({ kind: "pause" })} className={button.secondary}><PauseCircle className="size-4" /> Pause a bank</button>
              {pausedBanks.length > 0 && <button type="button" onClick={() => setDialog({ kind: "resume" })} className={button.secondary}><PlayCircle className="size-4" /> Resume a bank</button>}
              <button type="button" onClick={() => setDialog({ kind: "history" })} className={button.secondary}><History className="size-4" /> View change history</button>
            </div>
            <p className="mt-3 text-xs text-[#63736b]">Changes apply to new accounts only. Existing customer accounts stay at the bank that opened them.</p>
          </>
        )}
      </section>

      <section aria-label="Customer virtual accounts" className="rounded-2xl border border-[#d7e2dc] bg-white p-6 shadow-[0_10px_30px_rgba(20,55,40,0.05)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="size-5 text-[#07845f]" />
            <div>
              <h2 className="text-lg font-bold text-[#17201c]">Customer virtual accounts ({visible.length})</h2>
              <p className="text-xs text-[#63736b]">Accounts already opened, whichever bank issued them.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select aria-label="Filter by bank" value={bankFilter} onChange={(event) => setBankFilter(event.target.value)} className="h-9 rounded-lg border border-[#cbd5d0] bg-white px-2 text-xs font-bold text-[#204236]">
              <option value="all">All banks</option>
              {BANKS.map((bank) => <option key={bank.id} value={bank.id}>{bank.name}</option>)}
            </select>
            <button type="button" onClick={() => void syncAccounts()} disabled={syncing} className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#b9ccc2] bg-white px-3 text-xs font-bold text-[#204236] hover:bg-[#edf5f0] disabled:opacity-60">
              {syncing && <Loader2 className="size-4 animate-spin" />} Sync accounts
            </button>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-y border-[#e2eae5] bg-[#f7faf8] text-xs uppercase tracking-[0.08em] text-[#718079]">
              <tr>
                <th className="px-4 py-3">Account number</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Bank</th>
                <th className="px-4 py-3">KYC tier</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e9efeb]">
              {visible.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-[#63736b]">{accounts.length === 0 ? "No customer virtual accounts yet." : `No accounts at ${bankName(bankFilter)}.`}</td></tr>
              ) : visible.map((account) => (
                <tr key={account.id}>
                  <td className="px-4 py-4 font-mono font-bold text-[#087851]">{account.accountNumber || "-"}</td>
                  <td className="px-4 py-4 font-medium text-[#17201c]">{account.accountName || "-"}</td>
                  <td className="px-4 py-4"><span className="inline-flex rounded-md bg-[#f0f5f2] px-2.5 py-1 text-xs font-bold text-[#204236]">{account.bankName || account.provider || "Providus Bank"}</span></td>
                  <td className="px-4 py-4">Tier {account.activeTier || 1}</td>
                  <td className="px-4 py-4"><span className="rounded-full bg-[#eaf9f0] px-2.5 py-1 text-xs font-bold text-[#17633d]">{account.status || "active"}</span></td>
                  <td className="px-4 py-4 text-[#63736b]">{formatDate(account.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {routing && dialog?.kind === "change" && <ChangeRoutingDialog state={routing} onClose={() => setDialog(null)} onDone={(text) => void finished(text)} />}
      {routing && dialog?.kind === "pause" && <PauseResumeDialog mode="pause" state={routing} onClose={() => setDialog(null)} onDone={(text) => void finished(text)} />}
      {routing && dialog?.kind === "resume" && <PauseResumeDialog mode="resume" state={routing} bank={dialog.bank} onClose={() => setDialog(null)} onDone={(text) => void finished(text)} />}
      {dialog?.kind === "history" && <HistoryDialog onClose={() => setDialog(null)} />}
    </div>
  )
}
