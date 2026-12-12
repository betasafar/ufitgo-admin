"use client"

import { useEffect, useState, type FormEvent } from "react"
import { AlertCircle, ArrowLeft, Check, Copy, KeyRound, LoaderCircle, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  AuthRequestError,
  confirmMfaSetupDuringLogin,
  startMfaSetupDuringLogin,
  verifyMfaLogin,
} from "@/lib/auth/client"
import type { AdminProfile } from "@/lib/auth/types"

interface MfaStepProps {
  mode: "verify" | "setup"
  mfaToken: string
  rememberMe: boolean
  onComplete: (admin: AdminProfile) => void
  onBack: () => void
}

/** Mid-login second factor: either entering a code from an already-enrolled authenticator (or a
 * backup code), or — once a week's grace period has passed without enrolling — a forced one-time
 * setup (QR code, confirm, save backup codes) completed in the same step before signing in. */
export function MfaStep({ mode, mfaToken, rememberMe, onComplete, onBack }: MfaStepProps) {
  const [code, setCode] = useState("")
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState("")
  const [manualEntryKey, setManualEntryKey] = useState("")
  const [loadingSetup, setLoadingSetup] = useState(mode === "setup")
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null)
  const [pendingAdmin, setPendingAdmin] = useState<AdminProfile | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (mode !== "setup") return
    let cancelled = false
    startMfaSetupDuringLogin(mfaToken)
      .then((result) => {
        if (cancelled) return
        setQrCodeDataUrl(result.qrCodeDataUrl)
        setManualEntryKey(result.manualEntryKey)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof AuthRequestError ? err.message : "Unable to start MFA setup. Please try again.")
      })
      .finally(() => {
        if (!cancelled) setLoadingSetup(false)
      })
    return () => {
      cancelled = true
    }
  }, [mode, mfaToken])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    if (!/^\d{6}$/.test(code.trim()) && mode === "setup") {
      setError("Enter the 6-digit code from your authenticator app.")
      return
    }
    setSubmitting(true)
    try {
      if (mode === "verify") {
        const result = await verifyMfaLogin(mfaToken, code.trim(), rememberMe)
        onComplete(result.admin)
      } else {
        const result = await confirmMfaSetupDuringLogin(mfaToken, code.trim(), rememberMe)
        setBackupCodes(result.backupCodes)
        setPendingAdmin(result.admin)
      }
    } catch (err) {
      setError(err instanceof AuthRequestError ? err.message : "Invalid verification code. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  function copyBackupCodes() {
    if (!backupCodes) return
    void navigator.clipboard.writeText(backupCodes.join("\n")).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    })
  }

  // Step 3 of forced setup: show the backup codes exactly once before letting them continue.
  if (backupCodes && pendingAdmin) {
    return (
      <div>
        <div className="mb-6 flex items-center gap-2 text-[#0b8060]">
          <ShieldCheck className="size-6" />
          <p className="text-xs font-bold uppercase tracking-[0.18em]">Two-factor authentication enabled</p>
        </div>
        <h1 className="font-brand text-2xl font-bold tracking-tight text-[#17201c]">Save your backup codes</h1>
        <p className="mt-3 text-sm leading-6 text-[#6f7773]">
          Each code works once, if you ever lose access to your authenticator app. Store them somewhere safe —
          they won&apos;t be shown again.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-lg border border-[#d9dfdc] bg-[#f7faf9] p-4 font-mono text-sm text-[#17201c]">
          {backupCodes.map((item) => (
            <span key={item}>{item}</span>
          ))}
        </div>
        <button
          type="button"
          onClick={copyBackupCodes}
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#08785a] hover:underline"
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? "Copied" : "Copy all codes"}
        </button>
        <Button
          type="button"
          onClick={() => onComplete(pendingAdmin)}
          className="mt-6 h-14 w-full rounded-lg bg-[#08ad80] text-base font-bold text-white hover:bg-[#078c69]"
        >
          I&apos;ve saved these — continue
        </Button>
      </div>
    )
  }

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#68716d] hover:text-[#17201c]"
      >
        <ArrowLeft className="size-4" /> Back
      </button>

      <div className="mb-6 flex items-center gap-2 text-[#0b8060]">
        <KeyRound className="size-6" />
        <p className="text-xs font-bold uppercase tracking-[0.18em]">
          {mode === "verify" ? "Two-factor verification" : "Set up two-factor authentication"}
        </p>
      </div>

      {mode === "setup" ? (
        <>
          <h1 className="font-brand text-2xl font-bold tracking-tight text-[#17201c]">
            Two-factor authentication is now required
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#6f7773]">
            Scan this QR code with Google Authenticator, Authy, or any TOTP app, then enter the 6-digit code it shows.
          </p>
          {loadingSetup ? (
            <div className="mt-6 flex items-center gap-2 text-sm text-[#6f7773]">
              <LoaderCircle className="size-4 animate-spin" /> Preparing setup…
            </div>
          ) : (
            qrCodeDataUrl && (
              <div className="mt-6 flex flex-col items-center gap-3 rounded-lg border border-[#d9dfdc] bg-[#f7faf9] p-5">
                {/* eslint-disable-next-line @next/next/no-img-element -- base64 QR data URI; Next's Image optimizer offers no benefit here */}
                <img src={qrCodeDataUrl} alt="MFA QR code" width={180} height={180} />
                <p className="text-center text-xs text-[#6f7773]">
                  Can&apos;t scan? Enter this key manually: <br />
                  <span className="font-mono font-bold text-[#17201c]">{manualEntryKey}</span>
                </p>
              </div>
            )
          )}
        </>
      ) : (
        <>
          <h1 className="font-brand text-2xl font-bold tracking-tight text-[#17201c]">Enter your code</h1>
          <p className="mt-3 text-sm leading-6 text-[#6f7773]">
            Open your authenticator app and enter the 6-digit code, or use one of your backup codes.
          </p>
        </>
      )}

      {error && (
        <div role="alert" className="mt-5 flex items-start gap-3 rounded-lg border border-[#f4c7c3] bg-[#fff4f2] px-4 py-3 text-sm font-medium text-[#9f261f]">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-5">
        <Input
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder={mode === "setup" ? "6-digit code" : "6-digit code or backup code"}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          disabled={submitting || loadingSetup}
          className="h-14 rounded-lg border-[#d9dfdc] bg-white text-center text-lg tracking-[0.3em] shadow-none placeholder:tracking-normal placeholder:text-[#aab1ae] focus-visible:border-[#07845f] focus-visible:ring-[#07845f]/15"
        />
        <Button
          type="submit"
          disabled={submitting || loadingSetup || !code.trim()}
          className="h-14 w-full rounded-lg bg-[#08ad80] text-base font-bold text-white hover:bg-[#078c69]"
        >
          {submitting ? <><LoaderCircle className="size-5 animate-spin" /> Verifying…</> : "Continue"}
        </Button>
      </form>
    </div>
  )
}
