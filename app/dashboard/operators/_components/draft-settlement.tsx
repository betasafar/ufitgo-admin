"use client"

import { useEffect, useState } from "react"
import { OnboardingInput, SearchableSelect } from "@/components/admin/onboarding-controls"

type Candidate = { accountName: string; bankCode: string; bankName: string | null; accountNumber: string; status: string }
type Bank = { code: string; name: string }
type Preview = { bankCode: string; accountNumber: string; accountName: string }

export function DraftSettlement({ draftId }: { draftId: string }) {
  const [candidate, setCandidate] = useState<Candidate | null>(null)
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
  const url = `/api/admin/operator-onboarding-drafts/${encodeURIComponent(draftId)}/settlement-account`

  useEffect(() => {
    let active = true
    fetch(url, { cache: "no-store" }).then(async (response) => {
      const result = await response.json()
      if (!response.ok) throw new Error(result?.message || "Unable to load settlement account")
      if (active) setCandidate(result)
    }).catch((err) => { if (active) setError(err instanceof Error ? err.message : "Unable to load settlement account") })
    return () => { active = false }
  }, [url])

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
      const result = await response.json()
      if (!response.ok) throw new Error(result?.message || "Unable to resolve settlement account")
      setCandidate(result)
      setPreview(null)
      setNotice("Bank account saved to the draft. It still needs approval before payouts can be made.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to resolve settlement account")
      setPreview(null); setPreviewError("Check the account name again before saving.")
    } finally { setLoading(false) }
  }

  return <section className="space-y-4 rounded-xl border border-[#dbe2de] bg-white p-5 sm:p-6">
    <h2 className="text-xl font-bold">Business bank account (Nigeria)</h2>
    <p className="text-sm text-gray-600">Choose a bank and enter the 10-digit account number. Check that the account name matches the registered business before saving. Saving an account does not approve it for payouts.</p>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
    {candidate && <p className="text-sm">Current: {candidate.accountName} · {candidate.bankName || candidate.bankCode} · ••••••{candidate.accountNumber.slice(-4)} · {candidate.status.replaceAll("_", " ")}</p>}
    <SearchableSelect label="Bank" value={bankCode} disabled={loading || !banks.length} onChange={setBankCode}
      options={[{ value: "", label: "Select a bank" }, ...banks.map((bank) => ({ value: bank.code, label: bank.name }))]} />
    {bankError && <p role="alert" className="text-sm text-red-700">{bankError} <button type="button" className="underline" onClick={() => setBankRetry((n) => n + 1)}>Retry</button></p>}
    <OnboardingInput label="Account number" value={accountNumber} disabled={loading} inputMode="numeric" maxLength={10} onChange={(event) => setAccountNumber(event.target.value.replace(/\D/g, "").slice(0, 10))} />
    {previewLoading && <p role="status" className="text-sm">Checking account name...</p>}
    {preview && preview.bankCode === bankCode && preview.accountNumber === accountNumber && <p role="status" className="text-sm font-semibold">Account name: {preview.accountName}</p>}
    {previewError && <p role="alert" className="text-sm text-red-700">{previewError} <button type="button" className="underline" onClick={() => setPreviewRetry((n) => n + 1)}>Retry</button></p>}
    <button type="button" disabled={loading || previewLoading || !preview || preview.bankCode !== bankCode || preview.accountNumber !== accountNumber}
      onClick={() => void resolve()} className="rounded-lg bg-[#07845f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save bank account</button>
  </section>
}
