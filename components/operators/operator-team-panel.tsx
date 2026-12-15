"use client"

import { useEffect, useState } from "react"
import { Loader2, Mail, Plus, Send, ShieldCheck, Trash2, UserRound, X } from "lucide-react"

type TeamOwner = {
  fullName: string
  firstName: string | null
  lastName: string | null
  email: string
  role: "owner"
  hasAccount: boolean
}

type TeamInvitation = {
  id: string
  firstName: string
  lastName: string
  fullName: string
  email: string
  role: string
  status: "draft" | "invited" | "expired" | "joined" | "deactivated"
  createdAt: string
  expiresAt: string | null
  sentAt: string | null
  joinedAt: string | null
  deactivatedAt: string | null
}

type TeamResponse = { owner: TeamOwner; invitations: TeamInvitation[] }

const ROLE_OPTIONS = [
  { value: "owner", label: "Owner" },
  { value: "admin", label: "Admin" },
  { value: "finance_admin", label: "Finance Admin" },
  { value: "visa_officer", label: "Visa Officer" },
  { value: "coordinator", label: "Coordinator" },
] as const

function roleLabel(role: string) {
  return ROLE_OPTIONS.find((option) => option.value === role)?.label || role.replaceAll("_", " ")
}

function statusBadge(status: TeamInvitation["status"]) {
  if (status === "joined") return { label: "Active", className: "bg-[#eaf9f3] text-[#0c6b50] border border-[#cfeee0]" }
  if (status === "invited") return { label: "Invited", className: "bg-[#eef5fb] text-[#215b87] border border-[#d3e3f1]" }
  if (status === "expired") return { label: "Expired", className: "bg-[#fff7df] text-[#8a6500] border border-[#f1e3b0]" }
  if (status === "deactivated") return { label: "Deactivated", className: "bg-[#f7f9f8] text-[#68716d] border border-[#dfe7e3]" }
  return { label: "Draft", className: "bg-[#f7f9f8] text-[#68716d] border border-[#dfe7e3]" }
}

/**
 * Admin-assisted equivalent of the operator's own self-service "Team" screen (mobile Partners
 * app): lets an admin add the very first owner login for an operator account that was set up
 * directly by an admin (no self-registration, so no owner identity exists yet), and manage
 * additional team members (Admin, Finance Admin, Visa Officer, Coordinator) the same way an
 * owner would from their own portal. Invitations go through the exact same
 * create+email+accept-with-password flow operators use themselves.
 */
export function OperatorTeamPanel({ operatorId, companyName }: { operatorId: string; companyName: string }) {
  const [team, setTeam] = useState<TeamResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [busyId, setBusyId] = useState<string | null>(null)

  const [adding, setAdding] = useState(false)
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<string>("")
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState("")

  async function load() {
    setLoading(true)
    setError("")
    try {
      const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/team`, { cache: "no-store" })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Unable to load this operator's team")
      setTeam(payload?.data || payload)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load this operator's team")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [operatorId])

  function openAdd() {
    setFirstName("")
    setLastName("")
    setEmail("")
    setRole(team?.owner.hasAccount ? "admin" : "owner")
    setFormError("")
    setAdding(true)
  }

  function closeAdd() {
    if (submitting) return
    setAdding(false)
  }

  async function submitAdd() {
    setFormError("")
    if (!firstName.trim() || !lastName.trim() || !email.trim() || !role) {
      setFormError("Enter a first name, last name, email address, and role.")
      return
    }
    setSubmitting(true)
    try {
      const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/team`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim(), role }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Unable to add this team member")
      setMessage(`Invitation sent to ${email.trim()}. They'll receive an email to verify their account and set a password.`)
      setAdding(false)
      await load()
    } catch (requestError) {
      setFormError(requestError instanceof Error ? requestError.message : "Unable to add this team member")
    } finally {
      setSubmitting(false)
    }
  }

  async function resend(draftId: string) {
    setBusyId(draftId)
    setMessage("")
    setError("")
    try {
      const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/team/${draftId}/resend`, { method: "POST" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Unable to resend this invitation")
      setMessage("Invitation resent.")
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to resend this invitation")
    } finally {
      setBusyId(null)
    }
  }

  async function cancel(draftId: string) {
    if (!window.confirm("Cancel this invitation draft?")) return
    setBusyId(draftId)
    setMessage("")
    setError("")
    try {
      const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/team/${draftId}`, { method: "DELETE" })
      if (!response.ok) throw new Error("Unable to cancel this invitation")
      setMessage("Invitation cancelled.")
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to cancel this invitation")
    } finally {
      setBusyId(null)
    }
  }

  async function deactivate(draftId: string) {
    if (!window.confirm("Remove this team member's access? They'll be signed out everywhere immediately.")) return
    setBusyId(draftId)
    setMessage("")
    setError("")
    try {
      const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/team/${draftId}/deactivate`, { method: "POST" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Unable to deactivate this team member")
      setMessage("Team member deactivated.")
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to deactivate this team member")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-brand text-xl font-bold text-[#17201c]">Team &amp; portal access</h3>
          <p className="mt-1 text-sm text-[#68716d]">Who can sign in to this operator's portal, and what they can do there.</p>
        </div>
        <button type="button" onClick={openAdd} className="inline-flex items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 py-2 text-sm font-bold text-white hover:bg-[#0b6b51]">
          <Plus className="size-4" /> Add team member
        </button>
      </div>

      {message && <p className="mt-4 rounded-lg bg-[#eaf9f3] px-3 py-2 text-sm font-semibold text-[#0c6b50]">{message}</p>}
      {error && <p className="mt-4 rounded-lg bg-[#fff0ee] px-3 py-2 text-sm font-semibold text-[#a43229]">{error}</p>}

      {loading ? (
        <div className="mt-6 flex items-center justify-center gap-2 py-10 text-sm text-[#7b8580]"><Loader2 className="size-4 animate-spin" /> Loading team…</div>
      ) : team ? (
        <>
          <div className="mt-5 rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.08em] text-[#78817d]"><ShieldCheck className="size-3.5" /> Organisation owner</div>
            {team.owner.hasAccount ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#17201c]">{team.owner.fullName}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#68716d]"><Mail className="size-3.5" /> {team.owner.email}</p>
                </div>
                <span className="rounded-full bg-[#eaf9f3] px-2.5 py-1 text-[11px] font-bold uppercase text-[#0c6b50]">Has portal access</span>
              </div>
            ) : (
              <p className="mt-2 text-sm leading-6 text-[#68716d]">This operator doesn&apos;t have a portal login yet. Add the owner below to give them access — they&apos;ll receive an email to verify their account and set a password.</p>
            )}
          </div>

          <div className="mt-5 space-y-2">
            {!team.invitations.length ? (
              <div className="rounded-xl border border-dashed border-[#d9dfdc] bg-[#f9fbfa] p-8 text-center text-sm text-[#7b8580]">No team invitations yet.</div>
            ) : (
              team.invitations.map((invite) => {
                const badge = statusBadge(invite.status)
                const canResend = invite.status === "draft" || invite.status === "invited" || invite.status === "expired"
                const canCancel = invite.status === "draft" || invite.status === "invited" || invite.status === "expired"
                const canDeactivate = invite.status === "joined" && invite.role !== "owner"
                return (
                  <article key={invite.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#edf1ef] bg-white p-4">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 place-items-center rounded-full bg-[#f3f6f4] text-[#52605a]"><UserRound className="size-4" /></span>
                      <div>
                        <p className="text-sm font-bold text-[#17201c]">{invite.fullName || invite.email}</p>
                        <p className="mt-0.5 text-xs text-[#68716d]">{invite.email} · {roleLabel(invite.role)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${badge.className}`}>{badge.label}</span>
                      {canResend && (
                        <button type="button" disabled={busyId === invite.id} onClick={() => void resend(invite.id)} title="Resend invitation" className="inline-flex size-9 items-center justify-center rounded-lg border border-[#d3dad7] text-[#52605a] hover:border-[#0d7d5f] hover:text-[#0d7d5f] disabled:opacity-50">
                          {busyId === invite.id ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                        </button>
                      )}
                      {canCancel && (
                        <button type="button" disabled={busyId === invite.id} onClick={() => void cancel(invite.id)} title="Cancel invitation" className="inline-flex size-9 items-center justify-center rounded-lg border border-[#f4d0ca] text-[#a43229] hover:bg-[#fff0ee] disabled:opacity-50">
                          <Trash2 className="size-4" />
                        </button>
                      )}
                      {canDeactivate && (
                        <button type="button" disabled={busyId === invite.id} onClick={() => void deactivate(invite.id)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#f4d0ca] px-3 text-xs font-bold text-[#a43229] hover:bg-[#fff0ee] disabled:opacity-50">
                          {busyId === invite.id ? <Loader2 className="size-4 animate-spin" /> : null} Deactivate
                        </button>
                      )}
                    </div>
                  </article>
                )
              })
            )}
          </div>
        </>
      ) : null}

      {adding && (
        <div role="dialog" aria-modal="true" aria-labelledby="add-team-member-title" className="fixed inset-0 z-[70] flex items-center justify-center bg-[#17201c]/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="add-team-member-title" className="font-brand text-lg font-bold text-[#17201c]">Add team member</h3>
                <p className="mt-1 text-xs text-[#68716d]">{companyName}</p>
              </div>
              <button type="button" aria-label="Close dialog" onClick={closeAdd} disabled={submitting} className="rounded-lg p-2 text-[#68716d] hover:bg-[#f3f6f4] disabled:opacity-50"><X className="size-4" /></button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#34413b]">First name
                  <input value={firstName} onChange={(event) => setFirstName(event.target.value)} maxLength={200} className="mt-1 h-10 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 text-sm" required />
                </label>
                <label className="block text-xs font-semibold text-[#34413b]">Last name
                  <input value={lastName} onChange={(event) => setLastName(event.target.value)} maxLength={200} className="mt-1 h-10 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 text-sm" required />
                </label>
              </div>
              <label className="block text-xs font-semibold text-[#34413b]">Email address
                <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} className="mt-1 h-10 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 text-sm" required />
              </label>
              <fieldset>
                <legend className="text-xs font-semibold text-[#34413b]">Role</legend>
                <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {ROLE_OPTIONS.map((option) => {
                    const disabled = option.value === "owner" && team?.owner.hasAccount
                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={disabled}
                        title={disabled ? "This operator already has an owner account" : undefined}
                        onClick={() => setRole(option.value)}
                        className={`h-10 rounded-lg border text-xs font-bold ${role === option.value ? "border-[#0d7d5f] bg-[#eaf9f3] text-[#0d7d5f]" : "border-[#d3dad7] text-[#52605a]"} disabled:cursor-not-allowed disabled:opacity-40`}
                      >
                        {option.label}
                      </button>
                    )
                  })}
                </div>
                {role === "owner" && <p className="mt-2 text-xs leading-5 text-[#68716d]">This creates the organisation&apos;s first portal login, with full access. Ownership can only move between team members afterwards via a separate transfer action.</p>}
              </fieldset>
            </div>
            {formError && <p role="alert" className="mt-3 text-sm text-[#b2382f]">{formError}</p>}
            <div className="mt-5 flex justify-end gap-2 border-t border-[#edf1ef] pt-4">
              <button type="button" disabled={submitting} onClick={closeAdd} className="rounded-lg border border-[#dbe2de] px-4 py-2 text-sm font-semibold text-[#34413b] disabled:opacity-50">Cancel</button>
              <button type="button" disabled={submitting} onClick={() => void submitAdd()} className="inline-flex items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                {submitting ? "Sending…" : "Send invitation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
