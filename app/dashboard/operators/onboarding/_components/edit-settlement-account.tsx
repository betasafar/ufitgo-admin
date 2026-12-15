"use client"

import { useEffect, useState } from "react"
import { OnboardingInput, SearchableSelect } from "@/components/admin/onboarding-controls"

type Bank = { code: string; name: string }
type Preview = { bankCode: string; accountNumber: string; accountName: string }

/**
 * Lets an admin correct an operator's settlement account while their application is under
 * review - e.g. details sent in by WhatsApp or email rather than through the portal. Mirrors
 * draft-settlement.tsx's preview/resolve flow, pointed at the operator-scoped review endpoints
 * instead of the draft-scoped ones (see AdminOperatorSettlementService on the backend for why
 * this needed its own endpoints rather than reusing the draft ones).
 */
export function EditSettlementAccount({ operatorId, onSaved }: { operatorId: string; onSaved: () => void }) {
  const [bankCode, setBankCode] = useState("")
  const [accountNumber, setAccountNumber] = useState("")
  const [banks, setBanks] = useState<Bank[]>([])
  const [bankError, setBankError] = useState("")
  const [bankRetry, setBankRetry] = useState(0)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [previewError, setPreviewError] = useState("")
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewRetry, setPreviewRetry] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const url = `/api/admin/operator-onboarding/${encodeURIComponent(operatorId)}/settlement-account`

  useEffect(() => {
    let active = true
    setBankError("")
    fetch(`${url}/banks`, { cache: "no-store" }).then(async (response) => {
      const result = await response.json()
      if (!response.ok) throw new Error(result?.message || "Unable to load banks")
      if (active) setBanks(result)
    }).catch((err) => { if (active) setBankError(err instanceof Error ? err.message : "Unable to load banks") })
    return () => { active = false }
  }, [url, bankRetry])

  useEffect(() => {
    let active = true
    setPreview(null); setPreviewError(""); setPreviewLoading(false)
    if (!bankCode || !/^[0-9]{10}$/.test(accountNumber)) return () => { active = false }
    setPreviewLoading(true)
    const timer = window.setTimeout(() => {
      fetch(`${url}/preview`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bankCode, accountNumber }) }).then(async (response) => {
        const result = await response.json()
        if (!response.ok) throw new Error(result?.message || "Unable to check account name")
        if (active) setPreview(result)
      }).catch((err) => { if (active) setPreviewError(err instanceof Error ? err.message : "Unable to check account name") })
        .finally(() => { if (active) setPreviewLoading(false) })
    }, 800)
    return () => { active = false; window.clearTimeout(timer) }
  }, [url, bankCode, accountNumber, previewRetry])

  const resolve = async () => {
    if (!preview || preview.bankCode !== bankCode || preview.accountNumber !== accountNumber) return
    setLoading(true); setError(""); setNotice("")
    try {
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bankCode, accountNumber, expectedName: preview.accountName }) })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.message || "Unable to resolve settlement account")
      setPreview(null)
      setBankCode(""); setAccountNumber("")
      setNotice("Bank account corrected. Every section was reset to pending for re-review.")
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to resolve settlement account")
      setPreview(null); setPreviewError("Check the account name again before saving.")
    } finally { setLoading(false) }
  }

  return (
    <div className="mt-4 rounded-xl border border-dashed border-[#cbd5d0] bg-[#f9fbfa] p-4">
      <h4 className="text-sm font-bold text-[#17201c]">Correct bank account</h4>
      <p className="mt-1 text-xs text-[#68716d]">Use this if the operator sent corrected bank details by WhatsApp or email. Saving resets every section back to pending for re-review.</p>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-2 text-sm text-green-700">{notice}</p>}
      <div className="mt-3 space-y-3">
        <SearchableSelect label="Bank" value={bankCode} disabled={loading || !banks.length} onChange={setBankCode}
          options={[{ value: "", label: "Select a bank" }, ...banks.map((bank) => ({ value: bank.code, label: bank.name }))]} />
        {bankError && <p role="alert" className="text-sm text-red-700">{bankError} <button type="button" className="underline" onClick={() => setBankRetry((n) => n + 1)}>Retry</button></p>}
        <OnboardingInput label="Account number" value={accountNumber} disabled={loading} inputMode="numeric" maxLength={10} onChange={(event) => setAccountNumber(event.target.value.replace(/\D/g, "").slice(0, 10))} />
        {previewLoading && <p role="status" className="text-sm">Checking account name...</p>}
        {preview && preview.bankCode === bankCode && preview.accountNumber === accountNumber && <p role="status" className="text-sm font-semibold">Account name: {preview.accountName}</p>}
        {previewError && <p role="alert" className="text-sm text-red-700">{previewError} <button type="button" className="underline" onClick={() => setPreviewRetry((n) => n + 1)}>Retry</button></p>}
        <button type="button" disabled={loading || previewLoading || !preview || preview.bankCode !== bankCode || preview.accountNumber !== accountNumber}
          onClick={() => void resolve()} className="rounded-lg bg-[#07845f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save corrected account</button>
      </div>
    </div>
  )
}
