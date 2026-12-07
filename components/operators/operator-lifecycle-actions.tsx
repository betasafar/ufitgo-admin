"use client"

import { useCallback, useEffect, useState } from "react"
import { AlertTriangle, ArrowRightLeft, Clock3, Loader2, LockKeyhole, Power, X } from "lucide-react"
import { useAdminSession } from "@/components/auth/session-provider"

type Candidate = {
  membershipId: string
  email: string
  firstName: string
  lastName: string
  phone?: string | null
  role: string
  status: string
}

type LifecycleEvent = {
  id: string
  action: "ownership_transferred" | "closed"
  reason: string
  actorAdminId: string
  createdAt: string
  metadata?: { previousOwnerEmail?: string; newOwnerEmail?: string }
}

type LifecycleState = {
  operator: { closedAt?: string | null; isActive: boolean }
  owner: { email: string; firstName?: string; lastName?: string } | null
  candidates: Candidate[]
  events: LifecycleEvent[]
}

type TransferDraft = {
  memberEmail: string
  title: string
  firstName: string
  lastName: string
  phone: string
  nin: string
  reason: string
  confirmation: string
  password: string
}

type CloseDraft = {
  reason: string
  confirmation: string
  password: string
}

const emptyTransfer: TransferDraft = {
  memberEmail: "",
  title: "",
  firstName: "",
  lastName: "",
  phone: "",
  nin: "",
  reason: "",
  confirmation: "",
  password: "",
}

function dateLabel(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })
}

export function OperatorLifecycleActions({
  operatorId,
  companyName,
  verificationStatus,
  isActive,
  closedAt,
  onClosed,
  onTransferred,
}: {
  operatorId: string
  companyName: string
  verificationStatus?: string
  isActive: boolean
  closedAt?: string | null
  onClosed: () => void
  onTransferred: (details: Pick<TransferDraft, "memberEmail" | "title" | "firstName" | "lastName" | "phone" | "nin">) => void
}) {
  const { admin } = useAdminSession()
  const [lifecycle, setLifecycle] = useState<LifecycleState | null>(null)
  const [action, setAction] = useState<"transfer" | "close" | null>(null)
  const [transfer, setTransfer] = useState<TransferDraft>(emptyTransfer)
  const [close, setClose] = useState<CloseDraft>({ reason: "", confirmation: "", password: "" })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  const loadLifecycle = useCallback(async () => {
    const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/lifecycle`, { cache: "no-store" })
    const payload = await response.json().catch(() => null)
    if (!response.ok) throw new Error(payload?.message || "Unable to load organisation lifecycle details")
    setLifecycle(payload?.data || payload)
  }, [operatorId])

  useEffect(() => {
    void loadLifecycle().catch((requestError) => {
      setError(requestError instanceof Error ? requestError.message : "Unable to load lifecycle details.")
    })
  }, [loadLifecycle])

  const updateTransfer = <K extends keyof TransferDraft>(key: K, value: TransferDraft[K]) => {
    setTransfer((current) => ({ ...current, [key]: value }))
  }

  const selectCandidate = (email: string) => {
    const candidate = lifecycle?.candidates.find((item) => item.email === email)
    setTransfer({
      ...emptyTransfer,
      memberEmail: email,
      firstName: candidate?.firstName || "",
      lastName: candidate?.lastName || "",
      phone: candidate?.phone || "",
    })
  }

  const submit = async () => {
    if (!action) return
    setBusy(true)
    setError("")
    setNotice("")
    try {
      const payload = { ...(action === "transfer" ? transfer : close), actorAdminId: String(admin.id) }
      const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/${action === "transfer" ? "transfer-owner" : "close"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.message || "Unable to complete organisation lifecycle action")
      setNotice(result?.message || (action === "transfer" ? "Ownership transferred." : "Organisation closed."))
      if (action === "close") onClosed()
      else onTransferred(transfer)
      setAction(null)
      setTransfer(emptyTransfer)
      setClose({ reason: "", confirmation: "", password: "" })
      await loadLifecycle()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to complete the action.")
    } finally {
      setBusy(false)
    }
  }

  const permanentlyClosed = Boolean(closedAt || lifecycle?.operator.closedAt)
  const canTransfer = verificationStatus?.toLowerCase() === "approved" && !permanentlyClosed

  return (
    <>
      <section className="rounded-2xl border border-[#dbe2de] bg-white p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-brand text-lg font-bold text-[#17201c]">Organisation lifecycle</h3>
            <p className="mt-1 text-xs leading-5 text-[#68716d]">
              Transfer legal ownership to an existing team member or permanently close this organisation.
            </p>
          </div>
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
            permanentlyClosed ? "bg-[#fff0ee] text-[#a43229]" : isActive ? "bg-[#eaf9f3] text-[#0c6b50]" : "bg-[#fff6dc] text-[#8a6500]"
          }`}>
            {permanentlyClosed ? "Closed" : isActive ? "Active" : "Suspended"}
          </span>
        </div>

        {lifecycle?.owner && (
          <div className="mt-4 rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-3 text-sm">
            <span className="text-[#68716d]">Current owner</span>
            <div className="mt-1 font-bold text-[#17201c]">
              {[lifecycle.owner.firstName, lifecycle.owner.lastName].filter(Boolean).join(" ") || lifecycle.owner.email}
            </div>
            <div className="text-xs text-[#68716d]">{lifecycle.owner.email}</div>
          </div>
        )}

        {!permanentlyClosed && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={!canTransfer || busy} onClick={() => setAction("transfer")}
              className="inline-flex items-center gap-2 rounded-lg border border-[#07845f] px-3 py-2 text-xs font-bold text-[#0c6b50] disabled:cursor-not-allowed disabled:opacity-50">
              <ArrowRightLeft className="size-3.5" /> Transfer owner
            </button>
            <button type="button" disabled={!canTransfer || busy} onClick={() => setAction("close")}
              className="inline-flex items-center gap-2 rounded-lg bg-[#fff0ee] px-3 py-2 text-xs font-bold text-[#a43229] disabled:cursor-not-allowed disabled:opacity-50">
              <Power className="size-3.5" /> Permanently close
            </button>
          </div>
        )}
        {!canTransfer && !permanentlyClosed && (
          <p className="mt-2 text-xs text-[#8a6500]">These actions are available after the organisation is approved. To reject or stop an application still under review, use Request changes or Reject in the review workspace instead.</p>
        )}
        {permanentlyClosed && (
          <div className="mt-3 rounded-lg bg-[#fff0ee] p-3 text-xs leading-5 text-[#8f3028]">
            Closed {lifecycle?.operator.closedAt ? dateLabel(lifecycle.operator.closedAt) : closedAt ? dateLabel(closedAt) : ""}.
            This action preserves bookings and financial history; access and memberships are permanently revoked.
          </div>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-[#b2382f]">{error}</p>}
        {notice && <p role="status" className="mt-3 text-sm font-semibold text-[#0c6b50]">{notice}</p>}

        <div className="mt-5 border-t border-[#edf1ef] pt-4">
          <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.08em] text-[#68716d]">
            <Clock3 className="size-3.5" /> Recent lifecycle history
          </h4>
          {lifecycle?.events.length ? (
            <ol className="mt-3 space-y-3">
              {lifecycle.events.slice(0, 5).map((event) => (
                <li key={event.id} className="border-l-2 border-[#d9e8e1] pl-3">
                  <div className="text-xs font-bold text-[#17201c]">
                    {event.action === "closed" ? "Organisation closed" : "Ownership transferred"}
                    <span className="ml-2 font-normal text-[#78817d]">{dateLabel(event.createdAt)}</span>
                  </div>
                  {event.action === "ownership_transferred" && (
                    <div className="mt-1 text-xs text-[#68716d]">
                      {event.metadata?.previousOwnerEmail || "Previous owner"} → {event.metadata?.newOwnerEmail || "New owner"}
                    </div>
                  )}
                  <p className="mt-1 text-xs text-[#68716d]">{event.reason}</p>
                </li>
              ))}
            </ol>
          ) : lifecycle ? (
            <p className="mt-2 text-xs text-[#78817d]">No ownership transfers or closure actions recorded.</p>
          ) : (
            <p className="mt-2 flex items-center gap-2 text-xs text-[#78817d]"><Loader2 className="size-3 animate-spin" /> Loading history…</p>
          )}
        </div>
      </section>

      {action && (
        <div role="dialog" aria-modal="true" aria-labelledby="lifecycle-dialog-title"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#17201c]/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="lifecycle-dialog-title" className="font-brand text-lg font-bold text-[#17201c]">
                  {action === "transfer" ? "Transfer organisation ownership" : "Permanently close organisation"}
                </h3>
                <p className="mt-1 text-xs text-[#68716d]">{companyName}</p>
              </div>
              <button type="button" aria-label="Close dialog" onClick={() => setAction(null)} disabled={busy}
                className="rounded-lg p-2 text-[#68716d] hover:bg-[#f3f6f4] disabled:opacity-50"><X className="size-4" /></button>
            </div>

            {action === "close" && (
              <div className="mt-4 flex gap-3 rounded-xl border border-[#f1d2cd] bg-[#fff7f5] p-3 text-xs leading-5 text-[#8f3028]">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <p>This cannot be undone. The organisation will be taken offline, all team memberships and invitations will be revoked, and users will be signed out. Booking and financial records are retained.</p>
              </div>
            )}

            <div className="mt-4 space-y-3">
              {action === "transfer" ? (
                <>
                  <label className="block text-xs font-semibold text-[#34413b]">
                    New owner (existing team member)
                    <select value={transfer.memberEmail} onChange={(event) => selectCandidate(event.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 text-sm" required>
                      <option value="">Select a team member</option>
                      {lifecycle?.candidates.map((candidate) => (
                        <option key={candidate.membershipId} value={candidate.email}>
                          {[candidate.firstName, candidate.lastName].filter(Boolean).join(" ") || candidate.email} — {candidate.email}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Title" value={transfer.title} onChange={(value) => updateTransfer("title", value)} />
                    <Field label="First name" value={transfer.firstName} onChange={(value) => updateTransfer("firstName", value)} required />
                    <Field label="Last name" value={transfer.lastName} onChange={(value) => updateTransfer("lastName", value)} required />
                    <Field label="Phone" value={transfer.phone} onChange={(value) => updateTransfer("phone", value)} required />
                    <Field label="NIN / identity reference" value={transfer.nin} onChange={(value) => updateTransfer("nin", value)} required />
                  </div>
                  <p className="text-xs leading-5 text-[#68716d]">Confirm the legal ownership change outside UfitGo before submitting. These details replace the organisation’s current business-owner record.</p>
                </>
              ) : null}
              <label className="block text-xs font-semibold text-[#34413b]">
                Reason (required for audit)
                <textarea value={action === "transfer" ? transfer.reason : close.reason}
                  onChange={(event) => action === "transfer"
                    ? updateTransfer("reason", event.target.value)
                    : setClose((current) => ({ ...current, reason: event.target.value }))}
                  rows={3} minLength={10} maxLength={500}
                  className="mt-1 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm" required />
              </label>
              <Field label={`Type “${companyName}” to confirm`} value={action === "transfer" ? transfer.confirmation : close.confirmation}
                onChange={(value) => action === "transfer"
                  ? updateTransfer("confirmation", value)
                  : setClose((current) => ({ ...current, confirmation: value }))} required />
              <label className="block text-xs font-semibold text-[#34413b]">
                Super Admin password
                <span className="relative mt-1 block">
                  <LockKeyhole className="absolute left-3 top-3 size-4 text-[#78817d]" />
                  <input type="password" autoComplete="current-password"
                    value={action === "transfer" ? transfer.password : close.password}
                    onChange={(event) => action === "transfer"
                      ? updateTransfer("password", event.target.value)
                      : setClose((current) => ({ ...current, password: event.target.value }))}
                    className="h-10 w-full rounded-lg border border-[#cbd5d0] bg-white pl-9 pr-3 text-sm" required />
                </span>
              </label>
            </div>
            {error && <p role="alert" className="mt-3 text-sm text-[#b2382f]">{error}</p>}
            <div className="mt-5 flex justify-end gap-2 border-t border-[#edf1ef] pt-4">
              <button type="button" disabled={busy} onClick={() => setAction(null)}
                className="rounded-lg border border-[#dbe2de] px-4 py-2 text-sm font-semibold text-[#34413b] disabled:opacity-50">Cancel</button>
              <button type="button" disabled={busy || !canTransfer}
                onClick={() => void submit()}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-white disabled:opacity-50 ${action === "transfer" ? "bg-[#07845f]" : "bg-[#b2382f]"}`}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : action === "transfer" ? <ArrowRightLeft className="size-4" /> : <Power className="size-4" />}
                {busy ? "Processing…" : action === "transfer" ? "Transfer ownership" : "Close organisation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function Field({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
}) {
  return (
    <label className="block text-xs font-semibold text-[#34413b]">
      {label}
      <input value={value} onChange={(event) => onChange(event.target.value)} required={required}
        className="mt-1 h-10 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 text-sm" />
    </label>
  )
}
