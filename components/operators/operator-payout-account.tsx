"use client"

import { useCallback, useEffect, useState } from "react"
import { CheckCircle2, Landmark, Loader2, ShieldAlert } from "lucide-react"
import { useAdminSession } from "@/components/auth/session-provider"

type Candidate = {
  id: string
  bankCode: string
  bankName: string | null
  accountNumber: string
  accountName: string
  resolvedAt: string
  submittedBy: string | null
  submissionReason?: string | null
}
type HistoryRow = { decision: string; reviewer: string; reason: string; createdAt: string; bankName: string | null; bankCode: string; accountNumber: string; accountName: string }
type Summary = {
  companyName: string | null
  onboardingRestricted: boolean
  approved: Candidate | null
  pending: Candidate | null
  verifiedLegalName: string | null
  cacDocumentId: number | null
  history: HistoryRow[]
}
type Bank = { name: string; code: string }

const BASE = "/api/admin/withdrawal-bank-reviews"

async function call(path: string, init?: RequestInit) {
  const response = await fetch(`${BASE}${path}`, { cache: "no-store", ...init })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const message = payload?.details?.message || payload?.message
    throw new Error(Array.isArray(message) ? message.join(" ") : message || `Request failed (HTTP ${response.status})`)
  }
  return payload
}

const last4 = (value: string) => `••••${value.slice(-4)}`
const when = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-NG", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
}
const field = "mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm font-normal outline-none focus:border-[#0d7d5f]"

export function OperatorPayoutAccount({ operatorId }: { operatorId: string }) {
  const { admin, can } = useAdminSession()
  const allowed = can(["settlements.manage"])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)

  const [banks, setBanks] = useState<Bank[] | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [bankCode, setBankCode] = useState("")
  const [accountNumber, setAccountNumber] = useState("")
  const [submitReason, setSubmitReason] = useState("")

  const [legalName, setLegalName] = useState("")
  const [reviewReason, setReviewReason] = useState("")

  const load = useCallback(async () => {
    try {
      const data: Summary = await call(`/operator/${operatorId}/summary`)
      setSummary(data)
      setLegalName((current) => current || data.verifiedLegalName || data.companyName || "")
      setError("")
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load the payout account.")
    }
  }, [operatorId])

  useEffect(() => { if (allowed) void load() }, [allowed, load])

  async function openForm() {
    setFormOpen(true)
    if (banks) return
    try {
      const list = await call("/banks")
      setBanks(Array.isArray(list) ? list : [])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load the bank list.")
    }
  }

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true)
    setError("")
    setNotice("")
    try {
      await action()
      setNotice(done)
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong.")
    } finally {
      setBusy(false)
    }
  }

  if (!allowed) {
    return (
      <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
        <h3 className="font-brand text-xl font-bold text-[#17201c]">Payout account</h3>
        <p className="mt-3 text-sm text-[#68716d]">You need the settlements permission to view or change a partner&apos;s payout account.</p>
      </section>
    )
  }

  const pending = summary?.pending ?? null
  const approved = summary?.approved ?? null
  const mine = Boolean(pending?.submittedBy && pending.submittedBy === `admin:${admin.id}`)
  const canSubmit = /^\d{3,6}$/.test(bankCode) && /^\d{10}$/.test(accountNumber) && submitReason.trim().length >= 10

  return (
    <section className="space-y-6 rounded-2xl border border-[#dbe2de] bg-white p-6">
      <div>
        <h3 className="flex items-center gap-2 font-brand text-xl font-bold text-[#17201c]"><Landmark className="size-5 text-[#07845f]" /> Payout account</h3>
        <p className="mt-1 text-sm text-[#68716d]">Where this partner is paid. An admin can propose a new account for a partner who cannot do it themselves, but a <strong>different admin</strong> must approve it, and the account name must match the verified business name.</p>
      </div>

      {error && <p role="alert" className="rounded-lg bg-[#fff0ee] p-3 text-sm font-semibold text-[#a43229]">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-[#eaf9f3] p-3 text-sm font-semibold text-[#0c6b50]">{notice}</p>}
      {!summary && !error && <p className="inline-flex items-center gap-2 text-sm text-[#68716d]"><Loader2 className="size-4 animate-spin" /> Loading…</p>}

      {summary?.onboardingRestricted && <p className="rounded-lg bg-[#fff8e6] p-3 text-sm font-semibold text-[#8a6116]">This partner is still being onboarded. Their payout account is reviewed as part of the application.</p>}

      {summary && !summary.onboardingRestricted && (
        <>
          <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Current approved account</p>
            {approved ? (
              <p className="mt-1 text-sm font-semibold text-[#17201c]">{approved.accountName} · {approved.bankName || `Bank ${approved.bankCode}`} · {last4(approved.accountNumber)}</p>
            ) : <p className="mt-1 text-sm text-[#68716d]">No approved payout account yet.</p>}
          </div>

          {pending && (
            <div className="rounded-xl border border-[#f1e0a9] bg-[#fffdf5] p-4">
              <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#8a6116]"><ShieldAlert className="size-4" /> Waiting for approval</p>
              <p className="mt-2 text-sm font-bold text-[#17201c]">{pending.accountName}</p>
              <p className="text-sm text-[#49615b]">{pending.bankName || `Bank ${pending.bankCode}`} · {pending.accountNumber}</p>
              <p className="mt-1 text-xs text-[#68716d]">
                Proposed {when(pending.resolvedAt)} {pending.submittedBy ? `by ${pending.submittedBy}` : "by the partner"}
                {pending.submissionReason ? ` — “${pending.submissionReason}”` : ""}
              </p>

              {mine ? (
                <div className="mt-4 space-y-3">
                  <p className="text-sm font-semibold text-[#8a6116]">You proposed this account, so a different admin has to approve it. You can withdraw it below.</p>
                  <label className="block text-sm font-bold text-[#35443e]">Reason
                    <input value={reviewReason} onChange={(event) => setReviewReason(event.target.value)} placeholder="At least 10 characters" className={field} />
                  </label>
                  <button type="button" disabled={busy || reviewReason.trim().length < 10}
                    onClick={() => void run(() => call(`/${pending.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision: "rejected", reason: reviewReason }) }), "Proposal withdrawn.")}
                    className="rounded-lg border border-[#b2382f] px-4 py-2 text-sm font-bold text-[#b2382f] disabled:opacity-50">Withdraw proposal</button>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <label className="block text-sm font-bold text-[#35443e]">Verified legal business name
                    <input value={legalName} onChange={(event) => setLegalName(event.target.value)} className={field} />
                  </label>
                  <p className="text-xs font-semibold text-[#8a6116]">
                    Bank account name: {pending.accountName}. Approve only if this is the same business as the legal name above; the system also checks it and refuses a mismatch.
                  </p>
                  {summary.cacDocumentId === null && <p className="text-xs font-semibold text-[#a43229]">No approved CAC certificate is on file for this partner, so this account cannot be approved yet.</p>}
                  <label className="block text-sm font-bold text-[#35443e]">Reason for your decision
                    <input value={reviewReason} onChange={(event) => setReviewReason(event.target.value)} placeholder="At least 10 characters" className={field} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy || reviewReason.trim().length < 10 || !legalName.trim() || summary.cacDocumentId === null}
                      onClick={() => void run(() => call(`/${pending.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision: "approved", reason: reviewReason, legalBusinessName: legalName, documentId: summary.cacDocumentId }) }), "Payout account approved. Payouts to a new account are held for 24 hours.")}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><CheckCircle2 className="size-4" /> Approve account</button>
                    <button type="button" disabled={busy || reviewReason.trim().length < 10}
                      onClick={() => void run(() => call(`/${pending.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision: "rejected", reason: reviewReason }) }), "Proposal rejected.")}
                      className="rounded-lg border border-[#b2382f] px-4 py-2 text-sm font-bold text-[#b2382f] disabled:opacity-50">Reject</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {!formOpen ? (
            <button type="button" onClick={() => void openForm()} className="rounded-lg border border-[#0d7d5f] bg-[#eaf9f3] px-4 py-2 text-sm font-bold text-[#0d7d5f]">Propose a new payout account</button>
          ) : (
            <div className="space-y-3 rounded-xl border border-[#dbe2de] p-4">
              <p className="text-sm font-bold text-[#17201c]">Propose a payout account on the partner&apos;s behalf</p>
              {pending && <p className="text-xs font-semibold text-[#8a6116]">This replaces the proposal that is currently waiting for approval.</p>}
              <label className="block text-sm font-bold text-[#35443e]">Bank
                <select value={bankCode} onChange={(event) => setBankCode(event.target.value)} className={field}>
                  <option value="">{banks ? "Choose a bank" : "Loading banks…"}</option>
                  {(banks ?? []).map((bank) => <option key={bank.code} value={bank.code}>{bank.name}</option>)}
                </select>
              </label>
              <label className="block text-sm font-bold text-[#35443e]">Account number
                <input value={accountNumber} inputMode="numeric" maxLength={10} onChange={(event) => setAccountNumber(event.target.value.replace(/\D/g, ""))} className={field} />
              </label>
              <label className="block text-sm font-bold text-[#35443e]">Why is it being changed?
                <input value={submitReason} onChange={(event) => setSubmitReason(event.target.value)} placeholder="e.g. Operator lost access to the old account (at least 10 characters)" className={field} />
              </label>
              <p className="text-xs text-[#68716d]">The bank confirms the account name when you submit. A different admin then approves it.</p>
              <div className="flex gap-2">
                <button type="button" disabled={busy || !canSubmit}
                  onClick={() => void run(async () => {
                    await call(`/operator/${operatorId}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bankCode, accountNumber, reason: submitReason }) })
                    setFormOpen(false); setAccountNumber(""); setSubmitReason(""); setBankCode("")
                  }, "Submitted. A different admin must approve it before it is used.")}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy && <Loader2 className="size-4 animate-spin" />} Submit for approval</button>
                <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 text-sm font-bold text-[#52605a]">Cancel</button>
              </div>
            </div>
          )}

          {summary.history.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Recent decisions</p>
              <ul className="mt-2 divide-y divide-[#edf1ef] rounded-xl border border-[#edf1ef]">
                {summary.history.map((row, index) => (
                  <li key={index} className="p-3 text-sm">
                    <p className="font-semibold text-[#17201c]"><span className={row.decision === "approved" ? "text-[#0c6b50]" : "text-[#a43229]"}>{row.decision === "approved" ? "Approved" : "Rejected"}</span> · {row.accountName} · {row.bankName || `Bank ${row.bankCode}`} {last4(row.accountNumber)}</p>
                    <p className="text-xs text-[#68716d]">{when(row.createdAt)} by {row.reviewer} — {row.reason}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  )
}
