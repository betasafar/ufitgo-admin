"use client"

import { useEffect, useState } from "react"
import { useAdminSession } from "@/components/auth/session-provider"
import { DocumentPreview } from "@/components/ui/document-preview"
import { SettlementAccountProtectionGuide } from "@/components/admin/settlement-account-protection-guide"

type Document = { id: string; type: string; uploadedAt: string }
type Snapshot = {
  version: number
  evidenceRevision: string
  draft: Record<string, unknown>
  documents: Document[]
  candidate: { id: string; bankCode: string; accountNumber: string; accountName: string; resolvedAt: string } | null
}

export function ReviewOnboardingEvidence({ operatorId }: { operatorId: string }) {
  const { admin } = useAdminSession()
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
      const actor = `admin:${admin.id}`
      const body = decision === "approve" ? { version: snapshot.version, evidenceRevision: snapshot.evidenceRevision,
        cacEvidenceId: cacId, candidateId: snapshot.candidate!.id, legalBusinessName: legalName.trim(), reason: reason.trim(), actor }
        : { version: snapshot.version, reason: reason.trim(), actor }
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
  const inputClass = "mt-2 block w-full rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm text-[#17201c] outline-none focus:border-[#0d7d5f]"
  return <section className="rounded-2xl border border-[#07845f]/30 bg-[#f6fbf9] p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff6dc] px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#8a6500]">Action required</span>
        <h4 className="mt-2 font-brand text-xl font-bold text-[#17201c]">Owner onboarding review</h4>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#68716d]">Review the submitted application and private CAC certificate. Confirm the registered legal name matches the resolved settlement account exactly before approval.</p>
      </div>
    </div>

    {loading && <p className="mt-4 text-sm text-[#68716d]">Loading review…</p>}
    {error && <p role="alert" className="mt-4 rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-4 py-3 text-sm font-semibold text-[#a43229]">{error}</p>}
    {stale && (
      <button type="button" className="mt-3 text-sm font-bold text-[#0d7d5f] hover:underline" onClick={() => setAttempt((value) => value + 1)}>
        Reload review
      </button>
    )}

    {snapshot && (
      <div className="mt-6 space-y-5">
        <details className="rounded-xl border border-[#e5ebe8] bg-white p-4">
          <summary className="cursor-pointer text-sm font-bold text-[#17201c]">Submitted application details</summary>
          <dl className="mt-4 grid gap-3 md:grid-cols-2">
            {Object.entries(snapshot.draft).map(([key, value]) => (
              <div key={key} className="rounded-lg border border-[#edf1ef] bg-[#f9fbfa] p-3">
                <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">{key.replace(/([A-Z])/g, " $1")}</dt>
                <dd className="mt-1 break-words text-sm font-semibold text-[#17201c]">{Array.isArray(value) ? value.join(", ") : typeof value === "boolean" ? (value ? "Yes" : "No") : String(value ?? "—")}</dd>
              </div>
            ))}
          </dl>
        </details>

        <div className="rounded-xl border border-[#e5ebe8] bg-white p-4">
          <h5 className="text-sm font-bold text-[#17201c]">Private onboarding documents</h5>
          {snapshot.documents.length === 0 ? (
            <p className="mt-2 text-sm text-[#68716d]">No documents found.</p>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {snapshot.documents.map((doc) => (
                <DocumentPreview
                  key={doc.id}
                  src={`${base}/evidence/${encodeURIComponent(doc.id)}/download`}
                  label={`${doc.type.replaceAll("_", " ")} — uploaded ${new Date(doc.uploadedAt).toLocaleDateString()}`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#e5ebe8] bg-white p-4">
          <label className="block text-sm font-bold text-[#17201c]">
            Reviewed CAC certificate
            <select value={cacId} onChange={(event) => { setCacId(event.target.value); setReviewedCac(false) }} className={inputClass}>
              <option value="">Select the CAC certificate you reviewed</option>
              {cacDocuments.map((doc) => <option key={doc.id} value={doc.id}>{doc.id} — {new Date(doc.uploadedAt).toLocaleDateString()}</option>)}
            </select>
          </label>
          <label className="mt-3 flex items-start gap-2 text-sm text-[#49615b]">
            <input type="checkbox" className="mt-0.5" checked={reviewedCac} onChange={(event) => setReviewedCac(event.target.checked)} />
            I downloaded and reviewed the selected CAC certificate.
          </label>
        </div>

        <div className="rounded-xl border border-[#e5ebe8] bg-white p-4">
          <p className="text-sm text-[#49615b]">Application company name: <strong className="text-[#17201c]">{String(snapshot.draft.companyName || "—")}</strong></p>
          <div className="mt-3 text-sm font-bold text-[#17201c]">
            <div className="flex items-center gap-1">
              <label htmlFor="review-legal-name">Registered legal name on CAC</label>
              <SettlementAccountProtectionGuide />
            </div>
            <input id="review-legal-name" value={legalName} maxLength={200} onChange={(event) => { setLegalName(event.target.value); setReviewedName(false) }} className={inputClass} />
            <span className="mt-1 block text-xs font-normal leading-5 text-[#68716d]">Type it from the certificate, not from the bank result. It becomes the business&apos;s permanent verified name; every future settlement account must be in it.</span>
          </div>
          <label className="mt-3 flex items-start gap-2 text-sm text-[#49615b]">
            <input type="checkbox" className="mt-0.5" checked={reviewedName} onChange={(event) => setReviewedName(event.target.checked)} />
            I confirmed this legal name against the CAC and application.
          </label>
        </div>

        <div className="rounded-xl border border-[#e5ebe8] bg-white p-4">
          {snapshot.candidate ? (
            <p className="text-sm text-[#49615b]">
              Settlement: bank code <strong className="text-[#17201c]">{snapshot.candidate.bankCode}</strong>, account <strong className="text-[#17201c]">{snapshot.candidate.accountNumber}</strong>, resolved name <strong className="text-[#17201c]">{snapshot.candidate.accountName}</strong>
            </p>
          ) : (
            <p className="text-sm text-[#68716d]">No pending settlement candidate is available.</p>
          )}
          <label className="mt-3 flex items-start gap-2 text-sm text-[#49615b]">
            <input type="checkbox" className="mt-0.5" checked={reviewedBank} onChange={(event) => setReviewedBank(event.target.checked)} />
            I confirmed the displayed settlement account and resolved name match the registered legal name.
          </label>
        </div>

        <label className="block text-sm font-bold text-[#17201c]">
          Review reason / rejection instructions
          <textarea value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} rows={3} className={inputClass} />
        </label>

        <div className="flex flex-wrap gap-3 pt-1">
          <button type="button" disabled={busy || stale} onClick={() => void decide("approve")} className="inline-flex items-center justify-center rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d] disabled:opacity-50">
            Approve application
          </button>
          <button type="button" disabled={busy || stale} onClick={() => void decide("reject")} className="inline-flex items-center justify-center rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-4 py-2.5 text-sm font-bold text-[#a43229] hover:bg-[#ffe1dc] disabled:opacity-50">
            Reject application
          </button>
        </div>
      </div>
    )}
  </section>
}
