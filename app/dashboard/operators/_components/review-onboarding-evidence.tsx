"use client"

import { useEffect, useState } from "react"

type Document = { id: string; type: string; uploadedAt: string }
type Snapshot = {
  version: number
  evidenceRevision: string
  draft: Record<string, unknown>
  documents: Document[]
  candidate: { id: string; bankCode: string; accountNumber: string; accountName: string; resolvedAt: string } | null
}

export function ReviewOnboardingEvidence({ operatorId }: { operatorId: string }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [cacId, setCacId] = useState("")
  const [legalName, setLegalName] = useState("")
  const [reason, setReason] = useState("")
  const [reviewedCac, setReviewedCac] = useState(false)
  const [reviewedName, setReviewedName] = useState(false)
  const [reviewedBank, setReviewedBank] = useState(false)
  const [stale, setStale] = useState(false)
  const base = `/api/admin/operator-onboarding/${encodeURIComponent(operatorId)}`
  useEffect(() => {
    let active = true
    setLoading(true)
    setSnapshot(null)
    setError("")
    setCacId(""); setLegalName(""); setReason("")
    setReviewedCac(false); setReviewedName(false); setReviewedBank(false); setStale(false)
    fetch(`${base}/review`, { cache: "no-store" }).then(async (response) => {
      if (response.status === 404 || response.status === 409) throw new Error("No submitted owner onboarding application is available for review. Legacy verification remains separate.")
      if (!response.ok) throw new Error("Onboarding review is unavailable for this application or your permissions.")
      const result = await response.json()
      if (!result || !Number.isSafeInteger(result.version) || typeof result.evidenceRevision !== "string" ||
          !result.draft || !Array.isArray(result.documents)) throw new Error("Invalid onboarding review response.")
      if (active) setSnapshot(result)
    }).catch((err) => { if (active) setError(err instanceof Error ? err.message : "Unable to load review") })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [base, attempt])

  const decide = async (decision: "approve" | "reject") => {
    if (!snapshot || busy || stale) return
    if (decision === "approve" && (!cacId || !snapshot.candidate || !reviewedCac || !reviewedName || !reviewedBank ||
        !legalName.trim() || reason.trim().length < 10)) {
      setError("Select and review the CAC, confirm the legal and bank names, and enter a review reason of at least 10 characters.")
      return
    }
    if (decision === "reject" && !reason.trim()) { setError("Enter a reason so the owner can correct their application."); return }
    setBusy(true); setError("")
    try {
      const body = decision === "approve" ? { version: snapshot.version, evidenceRevision: snapshot.evidenceRevision,
        cacEvidenceId: cacId, candidateId: snapshot.candidate!.id, legalBusinessName: legalName.trim(), reason: reason.trim() }
        : { version: snapshot.version, reason: reason.trim() }
      const response = await fetch(`${base}/${decision}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        if (response.status === 409) setStale(true)
        throw new Error(typeof result?.message === "string" ? result.message : "Review decision failed. Reload before retrying.")
      }
      if (decision === "approve" && result?.approvalEmailSent === false) {
        setStale(true)
        setError("Organisation approved, but the approval email could not be dispatched. Do not approve again. Contact support to arrange notification.")
        return
      }
      window.location.reload()
    } catch (err) { setError(err instanceof Error ? err.message : "Review decision failed.") }
    finally { setBusy(false) }
  }
  const cacDocuments = snapshot?.documents.filter((document) => document.type === "cac") ?? []
  return <div className="mt-8 rounded-2xl border border-[#edf1ef] bg-[#fafcfa] p-5">
    <h4 className="font-brand text-lg font-bold text-[#17201c]">Owner onboarding review</h4>
    <p className="mt-2 text-sm text-[#68716d]">Review the submitted application and private CAC certificate. Confirm the registered legal name matches the resolved settlement account exactly before approval.</p>
    {loading && <p className="mt-3 text-sm">Loading review...</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {stale && <button type="button" className="mt-2 underline" onClick={() => setAttempt((value) => value + 1)}>Reload review</button>}
    {snapshot && <div className="mt-4 space-y-4 text-sm">
      <details><summary className="cursor-pointer font-bold">Submitted application details</summary>
        <dl className="mt-3 grid gap-2 md:grid-cols-2">{Object.entries(snapshot.draft).map(([key, value]) =>
          <div key={key}><dt className="font-semibold">{key.replace(/([A-Z])/g, " $1")}</dt><dd className="break-words">{Array.isArray(value) ? value.join(", ") : typeof value === "boolean" ? (value ? "Yes" : "No") : String(value ?? "—")}</dd></div>)}</dl>
      </details>
      <div><h5 className="font-bold">Private onboarding documents</h5>
        {snapshot.documents.length === 0 && <p>No documents found.</p>}
        <ul className="mt-2 space-y-2">{snapshot.documents.map((doc) => <li key={doc.id}>
          <a href={`${base}/evidence/${encodeURIComponent(doc.id)}/download`} className="font-semibold text-[#0d7d5f] underline">
            {doc.type.replaceAll("_", " ")} — uploaded {new Date(doc.uploadedAt).toLocaleDateString()}
          </a></li>)}</ul>
      </div>
      <label className="block font-semibold">Reviewed CAC certificate
        <select value={cacId} onChange={(event) => { setCacId(event.target.value); setReviewedCac(false) }} className="mt-1 block w-full rounded border p-2">
          <option value="">Select the CAC certificate you reviewed</option>
          {cacDocuments.map((doc) => <option key={doc.id} value={doc.id}>{doc.id} — {new Date(doc.uploadedAt).toLocaleDateString()}</option>)}
        </select>
      </label>
      <label className="flex gap-2"><input type="checkbox" checked={reviewedCac} onChange={(event) => setReviewedCac(event.target.checked)} /> I downloaded and reviewed the selected CAC certificate.</label>
      <p>Application company name: <strong>{String(snapshot.draft.companyName || "—")}</strong></p>
      <label className="block font-semibold">Registered legal name on CAC
        <input value={legalName} maxLength={200} onChange={(event) => { setLegalName(event.target.value); setReviewedName(false) }} className="mt-1 block w-full rounded border p-2" />
      </label>
      <label className="flex gap-2"><input type="checkbox" checked={reviewedName} onChange={(event) => setReviewedName(event.target.checked)} /> I confirmed this legal name against the CAC and application.</label>
      {snapshot.candidate ? <p>Settlement: bank code <strong>{snapshot.candidate.bankCode}</strong>, account <strong>{snapshot.candidate.accountNumber}</strong>, resolved name <strong>{snapshot.candidate.accountName}</strong></p> : <p>No pending settlement candidate is available.</p>}
      <label className="flex gap-2"><input type="checkbox" checked={reviewedBank} onChange={(event) => setReviewedBank(event.target.checked)} /> I confirmed the displayed settlement account and resolved name match the registered legal name.</label>
      <label className="block font-semibold">Review reason / rejection instructions
        <textarea value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} className="mt-1 block w-full rounded border p-2" />
      </label>
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={busy || stale} onClick={() => void decide("approve")} className="rounded bg-[#0d7d5f] px-4 py-2 font-semibold text-white disabled:opacity-50">Approve application</button>
        <button type="button" disabled={busy || stale} onClick={() => void decide("reject")} className="rounded border border-red-700 px-4 py-2 font-semibold text-red-700 disabled:opacity-50">Reject application</button>
      </div>
    </div>}
  </div>
}
