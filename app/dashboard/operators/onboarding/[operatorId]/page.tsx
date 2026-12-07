"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { ArrowLeft, Loader2 } from "lucide-react"
import { useAdminSession } from "@/components/auth/session-provider"

const SECTION_KEYS = ["company_information", "licence", "director_contacts", "documents", "bank_account"] as const
type SectionKey = (typeof SECTION_KEYS)[number]

const SECTION_LABELS: Record<SectionKey, string> = {
  company_information: "Company information",
  licence: "Licence",
  director_contacts: "Director & contacts",
  documents: "Documents",
  bank_account: "Bank account",
}

// Which raw draft fields to show under "Submitted by partner" for each section. This is a
// reviewer convenience grouping of the onboarding wizard's existing draft fields - it does not
// change what's actually stored.
const SECTION_DRAFT_FIELDS: Record<SectionKey, string[]> = {
  company_information: ["companyName", "tradingName", "country", "state", "officeAddress", "cacNumber", "yearEstablished"],
  licence: ["licenceRelationship", "nahconLicense", "nahconLicenceExpiry", "principalName", "principalLicence", "principalLicenceExpiry"],
  director_contacts: ["directorTitle", "directorFirstName", "directorLastName", "directorPhone", "directorWhatsApp", "contactPersonName", "contactPersonPhone"],
  documents: [],
  bank_account: [],
}

// Per-section verification prompts. These are a reviewer aid only (local checkboxes, not
// persisted) - the only thing actually saved is the final Approve/Needs changes decision,
// message and internal note per section.
const SECTION_CHECKLIST: Record<SectionKey, string[]> = {
  company_information: [
    "Company name matches the legal name on the CAC certificate",
    "Registration number matches the uploaded certificate",
    "Office address is plausible for this business type",
  ],
  licence: [
    "Licence number found on the NAHCON register",
    "Expiry date matches the document",
    "Services match the document",
  ],
  director_contacts: [
    "Director name and phone are consistent with the application",
    "Phone number is not already associated with another partner",
    "Contact person details are complete",
  ],
  documents: [
    "CAC certificate is legible and not expired",
    "Business name on the certificate matches the application",
  ],
  bank_account: [
    "Resolved account name matches the registered legal business name",
    "Bank code and account number are valid",
    "Account is not already in use by another partner",
  ],
}

function fieldLabel(key: string) {
  return key.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase())
}

function formatValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "—"
  if (Array.isArray(value)) return value.join(", ")
  if (typeof value === "boolean") return value ? "Yes" : "No"
  return String(value)
}

type Section = {
  sectionKey: SectionKey
  status: "pending" | "approved" | "needs_changes"
  messageToPartner: string | null
  internalNote: string | null
  reviewedBy: string | null
  reviewedAt: string | null
  version: number
}

type SectionsResponse = { applicationStatus: string; sections: Section[]; summary: { total: number; approved: number; needsChanges: number; allApproved: boolean } }

type ReviewSnapshot = {
  id: string
  version: number
  evidenceRevision: string
  draft: Record<string, unknown>
  documents: Array<{ id: string; type: string; uploadedAt: string }>
  candidate: { id: string; bankCode: string; accountNumber: string; accountName: string; resolvedAt: string } | null
}

function sectionStatusTone(status: Section["status"]) {
  if (status === "approved") return "bg-[#eaf9f3] text-[#0c6b50]"
  if (status === "needs_changes") return "bg-[#fff0ee] text-[#b2382f]"
  return "bg-[#fff6dc] text-[#8a6500]"
}

function sectionStatusLabel(status: Section["status"]) {
  if (status === "approved") return "Approved"
  if (status === "needs_changes") return "Needs changes"
  return "Pending"
}

export default function ReviewOnboardingApplicationPage() {
  const params = useParams<{ operatorId: string }>()
  const operatorId = params.operatorId
  const { admin } = useAdminSession()

  const [selected, setSelected] = useState<SectionKey>("company_information")
  const [checklist, setChecklist] = useState<Record<string, boolean>>({})
  const [decision, setDecision] = useState<"approved" | "needs_changes">("approved")
  const [message, setMessage] = useState("")
  const [internalNote, setInternalNote] = useState("")
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [finalBusy, setFinalBusy] = useState(false)
  const [finalError, setFinalError] = useState("")

  const sectionsQuery = useQuery<SectionsResponse>({
    queryKey: ["onboarding-sections", operatorId],
    queryFn: async () => {
      const response = await fetch(`/api/admin/operator-onboarding/${operatorId}/sections`, { cache: "no-store" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to load sections")
      return payload
    },
  })

  const snapshotQuery = useQuery<ReviewSnapshot>({
    queryKey: ["onboarding-review-snapshot", operatorId],
    queryFn: async () => {
      const response = await fetch(`/api/admin/operator-onboarding/${operatorId}/review`, { cache: "no-store" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to load the submitted application")
      return payload
    },
  })

  const currentSection = sectionsQuery.data?.sections.find((section) => section.sectionKey === selected)

  useEffect(() => {
    setChecklist({})
    setMessage(currentSection?.messageToPartner || "")
    setInternalNote(currentSection?.internalNote || "")
    setDecision(currentSection?.status === "needs_changes" ? "needs_changes" : "approved")
    setSaveError("")
  }, [selected, currentSection?.messageToPartner, currentSection?.internalNote, currentSection?.status])

  const companyName = (snapshotQuery.data?.draft?.companyName as string) || `Partner #${operatorId}`
  const cacDocuments = useMemo(() => snapshotQuery.data?.documents.filter((doc) => doc.type === "cac") || [], [snapshotQuery.data])

  const saveDecision = async () => {
    if (decision === "needs_changes" && message.trim().length < 1) {
      setSaveError("A message to the partner is required when requesting changes.")
      return
    }
    setSaving(true)
    setSaveError("")
    try {
      const response = await fetch(`/api/admin/operator-onboarding/${operatorId}/sections/${selected}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actor: `admin:${admin.id}`, decision, message: message.trim(), internalNote: internalNote.trim() }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to save this decision")
      await sectionsQuery.refetch()
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Unable to save this decision")
    } finally {
      setSaving(false)
    }
  }

  const requestChangesOnWholeApplication = async () => {
    const reason = window.prompt("Reason to send back to the partner (visible to them):")
    if (!reason || !reason.trim()) return
    setFinalBusy(true)
    setFinalError("")
    try {
      const response = await fetch(`/api/admin/operator-onboarding/${operatorId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: snapshotQuery.data?.version, reason: reason.trim(), actor: `admin:${admin.id}` }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to request changes")
      window.location.href = "/dashboard/operators/onboarding"
    } catch (err) {
      setFinalError(err instanceof Error ? err.message : "Unable to request changes")
    } finally {
      setFinalBusy(false)
    }
  }

  const summary = sectionsQuery.data?.summary

  if (sectionsQuery.isLoading || snapshotQuery.isLoading) {
    return (
      <main className="p-5 sm:p-8">
        <div className="rounded-xl border border-[#dbe2de] bg-white p-10 text-center text-sm text-[#7b8580]">
          <div className="flex items-center justify-center gap-3"><Loader2 className="size-5 animate-spin text-[#07845f]" /> Loading application…</div>
        </div>
      </main>
    )
  }

  if (sectionsQuery.error || snapshotQuery.error) {
    const message = sectionsQuery.error instanceof Error ? sectionsQuery.error.message
      : snapshotQuery.error instanceof Error ? snapshotQuery.error.message : "Unable to load this application"
    return (
      <main className="p-5 sm:p-8">
        <div className="rounded-xl border border-[#f4d0ca] bg-[#fff0ee] p-6 text-[#a43229]">
          <p className="font-bold">Unable to load this application</p>
          <p className="mt-2 text-sm">{message}</p>
          <Link href="/dashboard/operators/onboarding" className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#a43229]">
            <ArrowLeft className="size-4" /> Back to queue
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <div>
        <Link href="/dashboard/operators/onboarding" className="text-sm font-semibold text-[#07845f] hover:underline">Partner onboarding / {companyName}</Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-brand text-3xl font-bold text-[#17201c]">Review application</h1>
          <div className="flex flex-wrap items-center gap-3">
            {summary && <span className="text-sm font-semibold text-[#49615b]">{summary.approved} of {summary.total} sections approved</span>}
            <button
              type="button"
              disabled={finalBusy}
              onClick={() => void requestChangesOnWholeApplication()}
              className="inline-flex items-center justify-center rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-4 py-2.5 text-sm font-bold text-[#a43229] hover:bg-[#ffe1dc] disabled:opacity-60"
            >
              Request changes
            </button>
            <Link
              href={`/dashboard/operators/${operatorId}?tab=compliance`}
              className={`inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-bold text-white ${summary?.allApproved ? "bg-[#07845f] hover:bg-[#056b4d]" : "bg-[#9fc9b9] pointer-events-none"}`}
              title={summary?.allApproved ? "All sections approved - finish on the partner profile" : "Approve all 5 sections first"}
            >
              Approve application
            </Link>
          </div>
        </div>
        {finalError && <p className="mt-2 text-sm font-semibold text-[#a43229]">{finalError}</p>}
      </div>

      <div className="grid gap-6 xl:grid-cols-[220px_minmax(0,1fr)_340px]">
        <aside className="space-y-2">
          <p className="px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#78817d]">Sections</p>
          {sectionsQuery.data?.sections.map((section) => {
            const isActive = selected === section.sectionKey
            return (
              <button
                key={section.sectionKey}
                type="button"
                onClick={() => setSelected(section.sectionKey)}
                className={`block w-full rounded-xl border p-3 text-left transition ${isActive ? "border-[#0d7d5f] bg-[#eaf9f3]" : "border-[#e5ebe8] bg-white hover:bg-[#f7faf9]"}`}
              >
                <span className="block text-sm font-bold text-[#17201c]">{SECTION_LABELS[section.sectionKey]}</span>
                <span className={`mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] ${sectionStatusTone(section.status)}`}>
                  {sectionStatusLabel(section.status)}
                </span>
              </button>
            )
          })}
        </aside>

        <section className="space-y-5">
          <div className="rounded-2xl border border-[#dbe2de] bg-white p-5">
            <h3 className="font-brand text-lg font-bold text-[#17201c]">Submitted by partner</h3>
            {SECTION_DRAFT_FIELDS[selected].length === 0 ? (
              <p className="mt-3 text-sm text-[#68716d]">See documents / settlement details below.</p>
            ) : (
              <dl className="mt-4 grid gap-3 md:grid-cols-2">
                {SECTION_DRAFT_FIELDS[selected].map((key) => (
                  <div key={key} className="rounded-lg border border-[#edf1ef] bg-[#f9fbfa] p-3">
                    <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">{fieldLabel(key)}</dt>
                    <dd className="mt-1 text-sm font-semibold text-[#17201c]">{formatValue(snapshotQuery.data?.draft?.[key])}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <div className="rounded-2xl border border-[#dbe2de] bg-white p-5">
            <h3 className="font-brand text-lg font-bold text-[#17201c]">Verification</h3>
            <p className="mt-1 text-xs text-[#68716d]">A checklist to guide your review. Only the decision on the right is saved.</p>
            <div className="mt-4 space-y-2.5">
              {SECTION_CHECKLIST[selected].map((prompt, index) => (
                <label key={index} className="flex items-start gap-2.5 text-sm text-[#36443f]">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={Boolean(checklist[prompt])}
                    onChange={(event) => setChecklist((current) => ({ ...current, [prompt]: event.target.checked }))}
                  />
                  {prompt}
                </label>
              ))}
            </div>
          </div>

          {selected === "documents" && (
            <div className="rounded-2xl border border-[#dbe2de] bg-white p-5">
              <h3 className="font-brand text-lg font-bold text-[#17201c]">Uploaded documents</h3>
              {!snapshotQuery.data?.documents.length ? (
                <p className="mt-3 text-sm text-[#68716d]">No documents uploaded yet.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {snapshotQuery.data.documents.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between rounded-lg border border-[#edf1ef] bg-[#f9fbfa] px-3 py-2">
                      <span className="text-sm font-semibold text-[#17201c]">{doc.type.replaceAll("_", " ")} — uploaded {new Date(doc.uploadedAt).toLocaleDateString()}</span>
                      <a
                        href={`/api/admin/operator-onboarding/${operatorId}/evidence/${encodeURIComponent(doc.id)}/download`}
                        target="_blank" rel="noreferrer"
                        className="text-xs font-bold text-[#0d7d5f] underline"
                      >
                        Open full size
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {selected === "bank_account" && (
            <div className="rounded-2xl border border-[#dbe2de] bg-white p-5">
              <h3 className="font-brand text-lg font-bold text-[#17201c]">Settlement account</h3>
              {!snapshotQuery.data?.candidate ? (
                <p className="mt-3 text-sm text-[#68716d]">No pending settlement candidate is available.</p>
              ) : (
                <dl className="mt-3 grid gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-[#edf1ef] bg-[#f9fbfa] p-3"><dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Bank code</dt><dd className="mt-1 text-sm font-semibold text-[#17201c]">{snapshotQuery.data.candidate.bankCode}</dd></div>
                  <div className="rounded-lg border border-[#edf1ef] bg-[#f9fbfa] p-3"><dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Account number</dt><dd className="mt-1 text-sm font-semibold text-[#17201c]">{snapshotQuery.data.candidate.accountNumber}</dd></div>
                  <div className="rounded-lg border border-[#edf1ef] bg-[#f9fbfa] p-3 md:col-span-2"><dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Resolved account name</dt><dd className="mt-1 text-sm font-semibold text-[#17201c]">{snapshotQuery.data.candidate.accountName}</dd></div>
                </dl>
              )}
            </div>
          )}
        </section>

        <aside className="h-fit rounded-2xl border border-[#dbe2de] bg-white p-5">
          <h3 className="font-brand text-lg font-bold text-[#17201c]">Decision: {SECTION_LABELS[selected]}</h3>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDecision("approved")}
              className={`rounded-lg border px-3 py-2 text-sm font-bold ${decision === "approved" ? "border-[#0d7d5f] bg-[#eaf9f3] text-[#0d7d5f]" : "border-[#d9dfdc] bg-white text-[#44544e]"}`}
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => setDecision("needs_changes")}
              className={`rounded-lg border px-3 py-2 text-sm font-bold ${decision === "needs_changes" ? "border-[#a43229] bg-[#fff0ee] text-[#a43229]" : "border-[#d9dfdc] bg-white text-[#44544e]"}`}
            >
              Needs changes
            </button>
          </div>

          <label className="mt-4 block text-sm font-bold text-[#17201c]">
            Message to partner{decision === "needs_changes" && <span className="text-[#a43229]"> (required)</span>}
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={3}
              placeholder="Required when you request changes"
              className="mt-2 block w-full rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm outline-none focus:border-[#0d7d5f]"
            />
          </label>

          <label className="mt-4 block text-sm font-bold text-[#17201c]">
            Internal note
            <textarea
              value={internalNote}
              onChange={(event) => setInternalNote(event.target.value)}
              rows={3}
              placeholder="Only admins see this"
              className="mt-2 block w-full rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm outline-none focus:border-[#0d7d5f]"
            />
          </label>

          {saveError && <p className="mt-3 text-sm font-semibold text-[#a43229]">{saveError}</p>}

          <button
            type="button"
            disabled={saving}
            onClick={() => void saveDecision()}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d] disabled:opacity-60"
          >
            {saving && <Loader2 className="size-4 animate-spin" />}
            Save decision
          </button>
        </aside>
      </div>
    </main>
  )
}
