"use client"

import { useEffect, useState } from "react"
import { AlertCircle, Check, Copy, KeyRound, Loader2, RefreshCw, ShieldCheck, ShieldOff } from "lucide-react"

type EnrollmentStep = "idle" | "qr" | "backup-codes"

/**
 * Self-service TOTP MFA enrollment from Settings > Security. MFA is mandatory platform-wide (see
 * the backend rollout memo) — there is deliberately no "disable" button here; only a Super Admin
 * can reset another admin's MFA (e.g. lost device), via Admin > Team.
 */
export function MfaSettingsCard() {
  const [loading, setLoading] = useState(true)
  const [mfaEnabled, setMfaEnabled] = useState(false)
  const [mfaRequiredAfter, setMfaRequiredAfter] = useState<string | null>(null)
  const [step, setStep] = useState<EnrollmentStep>("idle")
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState("")
  const [manualEntryKey, setManualEntryKey] = useState("")
  const [code, setCode] = useState("")
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [regenerateCode, setRegenerateCode] = useState("")
  const [showRegenerate, setShowRegenerate] = useState(false)

  const loadStatus = async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/admin/auth/me", { cache: "no-store" })
      const payload = await response.json().catch(() => null)
      setMfaEnabled(Boolean(payload?.mfaEnabled))
      setMfaRequiredAfter(payload?.mfaRequiredAfter || null)
    } catch {
      // Best-effort status check only; enrollment still works even if this fails.
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadStatus()
  }, [])

  const startEnrollment = async () => {
    setError("")
    setBusy(true)
    try {
      const response = await fetch("/api/admin/auth/mfa/enroll/start", { method: "POST" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to start MFA setup.")
      setQrCodeDataUrl(payload.qrCodeDataUrl)
      setManualEntryKey(payload.manualEntryKey)
      setStep("qr")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start MFA setup.")
    } finally {
      setBusy(false)
    }
  }

  const confirmEnrollment = async () => {
    setError("")
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6-digit code from your authenticator app.")
      return
    }
    setBusy(true)
    try {
      const response = await fetch("/api/admin/auth/mfa/enroll/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Invalid verification code.")
      setBackupCodes(payload.backupCodes || [])
      setStep("backup-codes")
      setMfaEnabled(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid verification code.")
    } finally {
      setBusy(false)
    }
  }

  const regenerateBackupCodes = async () => {
    setError("")
    if (!/^\d{6}$/.test(regenerateCode.trim())) {
      setError("Enter a current 6-digit code to confirm.")
      return
    }
    setBusy(true)
    try {
      const response = await fetch("/api/admin/auth/mfa/backup-codes/regenerate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: regenerateCode.trim() }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Invalid verification code.")
      setBackupCodes(payload.backupCodes || [])
      setStep("backup-codes")
      setShowRegenerate(false)
      setRegenerateCode("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid verification code.")
    } finally {
      setBusy(false)
    }
  }

  const copyBackupCodes = () => {
    void navigator.clipboard.writeText(backupCodes.join("\n")).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    })
  }

  if (loading) {
    return (
      <section className="mt-6 rounded-2xl border border-[#dbe2de] bg-white p-6 shadow-sm">
        <Loader2 className="size-5 animate-spin text-[#0d7d5f]" />
      </section>
    )
  }

  return (
    <section className="mt-6 rounded-2xl border border-[#dbe2de] bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-brand text-lg font-bold text-[#17201c]">Two-factor authentication</h2>
          <p className="mt-1 text-sm text-[#68716d]">
            Required for every admin account. Use Google Authenticator, Authy, or any TOTP app.
          </p>
        </div>
        {step === "idle" && (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${
              mfaEnabled ? "border-[#cfeee0] bg-[#eaf9f3] text-[#0c6b50]" : "border-[#f3d79a] bg-[#fff7e6] text-[#92650a]"
            }`}
          >
            {mfaEnabled ? <ShieldCheck className="size-3.5" /> : <ShieldOff className="size-3.5" />}
            {mfaEnabled ? "Enabled" : "Not enabled"}
          </span>
        )}
      </div>

      {!mfaEnabled && mfaRequiredAfter && step === "idle" && (
        <p className="mt-3 rounded-lg border border-[#f3d79a] bg-[#fff7e6] px-3 py-2 text-xs font-semibold text-[#8a5a00]">
          Set this up by {new Date(mfaRequiredAfter).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} — after that, you&apos;ll be required to finish setup before you can sign in.
        </p>
      )}

      {error && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-[#f4c7c3] bg-[#fff4f2] px-4 py-3 text-sm font-medium text-[#9f261f]">
          <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
        </div>
      )}

      {step === "idle" && !mfaEnabled && (
        <button
          type="button"
          onClick={() => void startEnrollment()}
          disabled={busy}
          className="mt-4 inline-flex h-11 items-center gap-2 rounded-lg bg-[#0d7d5f] px-5 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />} Enable two-factor authentication
        </button>
      )}

      {step === "idle" && mfaEnabled && !showRegenerate && (
        <button
          type="button"
          onClick={() => setShowRegenerate(true)}
          className="mt-4 inline-flex h-11 items-center gap-2 rounded-lg border border-[#c9d8d0] bg-white px-5 text-sm font-bold text-[#204236] hover:bg-[#edf5f0]"
        >
          <RefreshCw className="size-4" /> Regenerate backup codes
        </button>
      )}

      {step === "idle" && mfaEnabled && showRegenerate && (
        <div className="mt-4 max-w-sm space-y-3">
          <p className="text-xs text-[#68716d]">Enter a current code from your authenticator app to confirm.</p>
          <input
            inputMode="numeric"
            placeholder="6-digit code"
            value={regenerateCode}
            onChange={(event) => setRegenerateCode(event.target.value)}
            className="h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-center text-sm tracking-[0.3em] outline-none focus:border-[#0d7d5f]"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void regenerateBackupCodes()}
              disabled={busy}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0d7d5f] px-4 text-xs font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50"
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : null} Confirm
            </button>
            <button
              type="button"
              onClick={() => { setShowRegenerate(false); setRegenerateCode(""); setError("") }}
              className="inline-flex h-10 items-center rounded-lg border border-[#c9d8d0] bg-white px-4 text-xs font-bold text-[#204236] hover:bg-[#edf5f0]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {step === "qr" && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-col items-center gap-3 rounded-lg border border-[#edf1ef] bg-[#f9fbfa] p-5">
            {/* eslint-disable-next-line @next/next/no-img-element -- base64 QR data URI */}
            {qrCodeDataUrl && <img src={qrCodeDataUrl} alt="MFA QR code" width={180} height={180} />}
            <p className="text-center text-xs text-[#68716d]">
              Can&apos;t scan? Enter this key manually: <br />
              <span className="font-mono font-bold text-[#17201c]">{manualEntryKey}</span>
            </p>
          </div>
          <div className="max-w-xs">
            <input
              inputMode="numeric"
              autoFocus
              placeholder="6-digit code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className="h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-center text-sm tracking-[0.3em] outline-none focus:border-[#0d7d5f]"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void confirmEnrollment()}
              disabled={busy}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-[#0d7d5f] px-5 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : null} Confirm and enable
            </button>
            <button
              type="button"
              onClick={() => { setStep("idle"); setCode(""); setError("") }}
              className="inline-flex h-11 items-center rounded-lg border border-[#c9d8d0] bg-white px-5 text-sm font-bold text-[#204236] hover:bg-[#edf5f0]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {step === "backup-codes" && (
        <div className="mt-5 space-y-4">
          <p className="text-sm text-[#68716d]">
            Save these one-time backup codes somewhere safe — each works once, if you lose access to your
            authenticator app. They won&apos;t be shown again.
          </p>
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-[#d9dfdc] bg-[#f7faf9] p-4 font-mono text-sm text-[#17201c] sm:grid-cols-5">
            {backupCodes.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={copyBackupCodes}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#08785a] hover:underline"
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Copied" : "Copy all codes"}
            </button>
            <button
              type="button"
              onClick={() => { setStep("idle"); setCode(""); setError(""); void loadStatus() }}
              className="inline-flex h-10 items-center rounded-lg bg-[#0d7d5f] px-4 text-xs font-bold text-white hover:bg-[#0b6b51]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
