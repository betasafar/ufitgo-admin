"use client"

import { useState } from "react"
import { Loader2, LockKeyhole, Mail, X } from "lucide-react"

/**
 * A dedicated, Super-Admin-only action for changing an operator's login email - the one
 * entered to sign in, and the one password-reset codes are sent to. Kept separate from the
 * general "edit organisation profile" form (where the email field is read-only) so this is
 * always a deliberate, audited, step-up-authenticated action.
 */
export function OperatorEmailChangeAction({
  operatorId,
  companyName,
  currentEmail,
  onChanged,
}: {
  operatorId: string
  companyName: string
  currentEmail: string
  onChanged: (email: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [reason, setReason] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const close = () => {
    if (busy) return
    setOpen(false)
    setEmail("")
    setReason("")
    setConfirmation("")
    setPassword("")
    setError("")
  }

  const submit = async () => {
    setBusy(true)
    setError("")
    try {
      const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/change-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, reason, confirmation, password }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.message || "Unable to change the login email")
      onChanged(email.trim().toLowerCase())
      close()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to change the login email.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section className="rounded-2xl border border-[#dbe2de] bg-white p-5">
        <h3 className="font-brand text-lg font-bold text-[#17201c]">Login email</h3>
        <p className="mt-1 text-xs leading-5 text-[#68716d]">
          The email this operator signs in with and receives password-reset codes at.
        </p>
        <div className="mt-3 flex items-center gap-2 text-sm text-[#17201c]">
          <Mail className="size-4 text-[#66716c]" /> {currentEmail || "No email on file"}
        </div>
        <button type="button" onClick={() => setOpen(true)}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#07845f] px-3 py-2 text-xs font-bold text-[#0c6b50]">
          Change login email
        </button>
      </section>

      {open && (
        <div role="dialog" aria-modal="true" aria-labelledby="email-change-dialog-title"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#17201c]/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="email-change-dialog-title" className="font-brand text-lg font-bold text-[#17201c]">
                  Change login email
                </h3>
                <p className="mt-1 text-xs text-[#68716d]">{companyName}</p>
              </div>
              <button type="button" aria-label="Close dialog" onClick={close} disabled={busy}
                className="rounded-lg p-2 text-[#68716d] hover:bg-[#f3f6f4] disabled:opacity-50"><X className="size-4" /></button>
            </div>

            <div className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-[#34413b]">
                New login email
                <input type="email" value={email} onChange={(event) => setEmail(event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 text-sm" required />
              </label>
              <label className="block text-xs font-semibold text-[#34413b]">
                Reason (required for audit)
                <textarea value={reason} onChange={(event) => setReason(event.target.value)}
                  rows={3} minLength={10} maxLength={500}
                  className="mt-1 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm" required />
              </label>
              <label className="block text-xs font-semibold text-[#34413b]">
                {`Type "${companyName}" to confirm`}
                <input value={confirmation} onChange={(event) => setConfirmation(event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 text-sm" required />
              </label>
              <label className="block text-xs font-semibold text-[#34413b]">
                Super Admin password
                <span className="relative mt-1 block">
                  <LockKeyhole className="absolute left-3 top-3 size-4 text-[#78817d]" />
                  <input type="password" autoComplete="current-password" value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="h-10 w-full rounded-lg border border-[#cbd5d0] bg-white pl-9 pr-3 text-sm" required />
                </span>
              </label>
            </div>
            {error && <p role="alert" className="mt-3 text-sm text-[#b2382f]">{error}</p>}
            <div className="mt-5 flex justify-end gap-2 border-t border-[#edf1ef] pt-4">
              <button type="button" disabled={busy} onClick={close}
                className="rounded-lg border border-[#dbe2de] px-4 py-2 text-sm font-semibold text-[#34413b] disabled:opacity-50">Cancel</button>
              <button type="button" disabled={busy} onClick={() => void submit()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#07845f] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}
                {busy ? "Processing…" : "Change email"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
