"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { ArrowLeft, Check, Loader2, MoreHorizontal } from "lucide-react"
import { useAdminSession } from "@/components/auth/session-provider"
import { DocumentPreview } from "@/components/ui/document-preview"
import { SettlementAccountProtectionGuide } from "@/components/admin/settlement-account-protection-guide"
import { EditSettlementAccount } from "../_components/edit-settlement-account"
import { EditDocuments } from "../_components/edit-documents"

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

const REJECT_REASONS = [
  "Licence could not be verified",
  "Documents are not legible or appear altered",
  "Bank account does not match the business",
  "Duplicate application",
  "Other",
]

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
  checklist: Array<{ key: string; label: string; checkedBy: string | null; checkedAt: string | null }>
  checklistComplete: boolean
}

type SectionsResponse = { applicationStatus: string; sections: Section[]; summary: { total: number; approved: number; needsChanges: number; allApproved: boolean } }

type ReviewSnapshot = {
  id: string
  version: number
  evidenceRevision: string
  draft: Record<string, unknown>
  documents: Array<{ id: string; type: string; uploadedAt: string }>
  candidate: { id: string; bankCode: string; bankName: string | null; accountNumber: string; accountName: string; resolvedAt: string } | null
  /** True once the application has been approved or rejected: it can be read but not changed. */
  readOnly?: boolean
  status?: string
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

function formatReviewedAt(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleString("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
}

// Lists every not-yet-approved section (pending or already flagged) as a checkable row with an
// editable comment box. Checking a still-pending row lets the admin flag it right here too;
// unchecking (or never checking) a row leaves it untouched. Submitting persists a
// needs_changes decision for every checked row via the same per-section decide endpoint.
function SendToPartnerModal({
  operatorId,
  adminId,
  companyName,
  sections,
  onClose,
  onSuccess,
}: {
  readonly operatorId: string
  readonly adminId: number
  readonly companyName: string
  readonly sections: Section[]
  readonly onClose: () => void
  readonly onSuccess: () => void
}) {
  const [checked, setChecked] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    for (const section of sections) initial[section.sectionKey] = section.status === "needs_changes"
    return initial
  })
  const [messages, setMessages] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    for (const section of sections) initial[section.sectionKey] = section.messageToPartner || ""
    return initial
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const checkedKeys = Object.entries(checked).filter(([, value]) => value).map(([key]) => key)
  const canSubmit = checkedKeys.length > 0 && checkedKeys.every((key) => (messages[key] || "").trim().length > 0)

  const submit = async () => {
    setBusy(true)
    setError("")
    try {
      for (const key of checkedKeys) {
        const response = await fetch(`/api/admin/operator-onboarding/${operatorId}/sections/${key}/decide`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ actor: `admin:${adminId}`, decision: "needs_changes", message: messages[key].trim() }),
        })
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(payload?.message || `Unable to flag ${SECTION_LABELS[key as SectionKey]}`)
        }
      }
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send to partner")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Request changes" className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/50 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
        <h2 className="font-brand text-xl font-bold text-[#17201c]">Request changes</h2>
        <p className="mt-1 text-sm text-[#68716d]">{companyName} will see this as Action needed.</p>

        <div className="mt-5 space-y-3">
          {sections.length === 0 ? (
            <p className="text-sm text-[#68716d]">No sections are available to flag.</p>
          ) : (
            sections.map((section) => {
              const isChecked = Boolean(checked[section.sectionKey])
              return (
                <div key={section.sectionKey} className={`rounded-xl border p-3 transition ${isChecked ? "border-[#0d7d5f]" : "border-[#e5ebe8]"}`}>
                  <label className="flex items-center gap-2.5">
                    <input type="checkbox" checked={isChecked} onChange={(event) => setChecked((current) => ({ ...current, [section.sectionKey]: event.target.checked }))} />
                    <span className="text-sm font-bold text-[#17201c]">{SECTION_LABELS[section.sectionKey]}</span>
                  </label>
                  {isChecked && (
                    <textarea
                      value={messages[section.sectionKey] || ""}
                      onChange={(event) => setMessages((current) => ({ ...current, [section.sectionKey]: event.target.value }))}
                      rows={2}
                      placeholder="Explain what needs to change"
                      className="mt-2 block w-full rounded-lg border border-[#cbd5d0] bg-[#f9fbfa] px-3 py-2 text-sm outline-none focus:border-[#0d7d5f]"
                    />
                  )}
                </div>
              )
            })
          )}
        </div>

        <div className="mt-4 rounded-lg bg-[#fff6dc] px-3 py-2.5 text-xs font-semibold text-[#8a6500]">
          They get a push, an email and an Action needed card. Approved sections stay approved.
        </div>

        {error && <p className="mt-3 text-sm font-semibold text-[#a43229]">{error}</p>}

        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-[#d9dfdc] bg-white px-4 py-2.5 text-sm font-bold text-[#44544e] hover:bg-[#f7f9f8]">Cancel</button>
          <button type="button" disabled={!canSubmit || busy} onClick={() => void submit()} className="rounded-lg bg-[#f0b429] px-4 py-2.5 text-sm font-bold text-[#5c3d00] hover:bg-[#e0a51f] disabled:opacity-50">
            {busy ? "Sending…" : "Send to partner"}
          </button>
        </div>
      </div>
    </div>
  )
}

// Lets an admin correct any of this section's draft fields - e.g. details the operator sent in
// via WhatsApp or email rather than typing into the portal themselves. Submits the full current
// draft (with these fields overwritten) since the backend's adminUpdateDraft() is a full-replace,
// same as the operator's own save(). The backend resets every section back to pending on success,
// since previously-ticked approvals may no longer reflect the corrected content.
function EditDraftFieldsModal({
  operatorId,
  sectionLabel,
  fieldKeys,
  draft,
  version,
  onClose,
  onSuccess,
}: {
  operatorId: string
  sectionLabel: string
  fieldKeys: string[]
  draft: Record<string, unknown>
  version: number
  onClose: () => void
  onSuccess: () => void
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fieldKeys.map((key) => [key, typeof draft[key] === "string" ? draft[key] as string : ""])))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const submit = async () => {
    setBusy(true)
    setError("")
    try {
      const response = await fetch(`/api/admin/operator-onboarding/${operatorId}/draft`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version, draft: { ...draft, ...values } }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to save these changes")
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save these changes")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={`Edit ${sectionLabel}`} className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/50 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
        <h2 className="font-brand text-xl font-bold text-[#17201c]">Edit {sectionLabel}</h2>
        <p className="mt-1 text-sm text-[#68716d]">Use this if the operator sent corrected details by WhatsApp or email. Saving resets every section back to pending for re-review.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {fieldKeys.map((key) => (
            <label key={key} className="block text-sm font-bold text-[#17201c] sm:col-span-1">
              {fieldLabel(key)}
              {key === "licenceRelationship" ? (
                <select
                  value={values[key] ?? ""}
                  onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
                  className="mt-2 block w-full rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm font-normal outline-none focus:border-[#0d7d5f]"
                >
                  <option value="">Not set</option>
                  <option value="direct">Direct</option>
                  <option value="affiliate">Affiliate</option>
                </select>
              ) : (
                <input
                  value={values[key] ?? ""}
                  onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
                  className="mt-2 block w-full rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm font-normal outline-none focus:border-[#0d7d5f]"
                />
              )}
            </label>
          ))}
        </div>
        {error && <p className="mt-3 text-sm font-semibold text-[#a43229]">{error}</p>}
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-[#d9dfdc] bg-white px-4 py-2.5 text-sm font-bold text-[#44544e] hover:bg-[#f7f9f8]">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void submit()} className="rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d] disabled:opacity-50">
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  )
}

// Auto-derives the existing approve() endpoint's required CAC/settlement-matching parameters
// from data already reviewed section-by-section (the CAC doc and resolved bank account name),
// rather than asking the admin to re-specify them in yet another form.
function ApproveApplicationModal({
  operatorId,
  companyName,
  snapshot,
  onClose,
  onSuccess,
}: {
  operatorId: string
  companyName: string
  snapshot: ReviewSnapshot
  onClose: () => void
  onSuccess: () => void
}) {
  const [note, setNote] = useState("")
  const [legalName, setLegalName] = useState("")
  const [noCacJustification, setNoCacJustification] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const cacDoc = snapshot.documents.find((document) => document.type === "cac")
  const justificationValid = noCacJustification.trim().length >= 20
  const canApprove = Boolean(
    snapshot.candidate && legalName.trim().length >= 2 && (cacDoc || justificationValid),
  )

  const submit = async () => {
    if (!snapshot.candidate || !(cacDoc || justificationValid)) {
      setError("A pending settlement account is required, along with either a reviewed CAC certificate or a written justification for approving without one.")
      return
    }
    setBusy(true)
    setError("")
    try {
      const response = await fetch(`/api/admin/operator-onboarding/${operatorId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: snapshot.version,
          evidenceRevision: snapshot.evidenceRevision,
          ...(cacDoc ? { cacEvidenceId: cacDoc.id } : { noCacJustification: noCacJustification.trim() }),
          candidateId: snapshot.candidate.id,
          legalBusinessName: legalName.trim(),
          reason: note.trim() || "Approved after all 5 sections passed review.",
        }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to approve this partner")
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to approve this partner")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={`Approve ${companyName}`} className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/50 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
        <h2 className="font-brand text-xl font-bold text-[#17201c]">Approve {companyName}?</h2>
        <p className="mt-1 text-sm text-[#68716d]">All five sections are approved.</p>

        <ul className="mt-4 space-y-2 text-sm text-[#36443f]">
          <li className="flex items-center gap-2"><Check className="size-4 shrink-0 text-[#0c6b50]" /> Wallet and withdrawals turn on</li>
          <li className="flex items-center gap-2"><Check className="size-4 shrink-0 text-[#0c6b50]" /> They can publish packages and take bookings</li>
          <li className="flex items-center gap-2"><Check className="size-4 shrink-0 text-[#0c6b50]" /> The partner gets a push and an email</li>
        </ul>

        {!cacDoc && (
          <p className="mt-4 rounded-lg border border-[#f1e0a9] bg-[#fff6dc] px-3 py-2 text-xs font-semibold text-[#8a6500]">
            No CAC certificate is on file for this partner. You can still approve by discretion, but you must explain why below -
            this is recorded permanently on the approval record.
          </p>
        )}

        <div className="mt-4 text-sm font-bold text-[#17201c]">
          <div className="flex items-center gap-1">
            <label htmlFor="approve-legal-name">{cacDoc ? "Legal business name on the CAC certificate" : "Legal business name"}</label>
            <SettlementAccountProtectionGuide />
          </div>
          <input
            id="approve-legal-name"
            value={legalName}
            onChange={(event) => setLegalName(event.target.value)}
            placeholder={cacDoc ? "Type it exactly as written on the certificate" : "The partner's registered legal business name"}
            className="mt-2 block w-full rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm font-normal outline-none focus:border-[#0d7d5f]"
          />
          <span className="mt-1 block text-xs font-normal leading-5 text-[#68716d]">
            {cacDoc ? "Read it from the CAC certificate, don't copy the bank's name. " : "Don't copy the bank's name. "}
            The bank says this account belongs to
            <strong> {snapshot.candidate?.accountName || "(no account)"}</strong>; approval only works if both match. This name becomes
            the business&apos;s permanent verified name: every future settlement account must be in it.
          </span>
        </div>

        {!cacDoc && (
          <label className="mt-4 block text-sm font-bold text-[#17201c]">
            Justification for approving without a CAC certificate
            <textarea
              value={noCacJustification}
              onChange={(event) => setNoCacJustification(event.target.value)}
              rows={3}
              minLength={20}
              placeholder="Explain why this partner is being approved without a CAC certificate on file (at least 20 characters)"
              className="mt-2 block w-full rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm font-normal outline-none focus:border-[#0d7d5f]"
            />
          </label>
        )}

        <label className="mt-4 block text-sm font-bold text-[#17201c]">
          Note (optional)
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={3}
            placeholder="Visible to admins only"
            className="mt-2 block w-full rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm outline-none focus:border-[#0d7d5f]"
          />
        </label>

        {!canApprove && (
          <p className="mt-3 rounded-lg border border-[#f1e0a9] bg-[#fff6dc] px-3 py-2 text-xs font-semibold text-[#8a6500]">
            A pending settlement account and the legal business name are required, along with either a reviewed CAC certificate or
            a justification of at least 20 characters, before this can be approved.
          </p>
        )}
        {error && <p className="mt-3 text-sm font-semibold text-[#a43229]">{error}</p>}

        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-[#d9dfdc] bg-white px-4 py-2.5 text-sm font-bold text-[#44544e] hover:bg-[#f7f9f8]">Cancel</button>
          <button type="button" disabled={busy || !canApprove} onClick={() => void submit()} className="rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d] disabled:opacity-50">
            {busy ? "Approving…" : "Approve partner"}
          </button>
        </div>
      </div>
    </div>
  )
}

function RejectApplicationModal({
  operatorId,
  companyName,
  version,
  onClose,
  onSuccess,
}: {
  operatorId: string
  companyName: string
  version: number
  onClose: () => void
  onSuccess: () => void
}) {
  const [reasonCode, setReasonCode] = useState(REJECT_REASONS[0])
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const submit = async () => {
    if (!message.trim()) {
      setError("A message to the partner is required.")
      return
    }
    setBusy(true)
    setError("")
    try {
      const response = await fetch(`/api/admin/operator-onboarding/${operatorId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version, reason: `${reasonCode}: ${message.trim()}` }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to reject this application")
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reject this application")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Reject application" className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/50 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
        <h2 className="font-brand text-xl font-bold text-[#17201c]">Reject application</h2>
        <p className="mt-1 text-sm text-[#68716d]">This is final. {companyName} cannot reapply.</p>

        <label className="mt-4 block text-sm font-bold text-[#17201c]">
          Reason
          <select
            value={reasonCode}
            onChange={(event) => setReasonCode(event.target.value)}
            className="mt-2 block h-10 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 text-sm outline-none focus:border-[#0d7d5f]"
          >
            {REJECT_REASONS.map((reason) => <option key={reason} value={reason}>{reason}</option>)}
          </select>
        </label>

        <label className="mt-4 block text-sm font-bold text-[#17201c]">
          Message to partner <span className="text-[#a43229]">*</span>
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={4}
            placeholder="Explain why. This is sent by email."
            className="mt-2 block w-full rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm outline-none focus:border-[#0d7d5f]"
          />
        </label>

        {error && <p className="mt-3 text-sm font-semibold text-[#a43229]">{error}</p>}

        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-[#d9dfdc] bg-white px-4 py-2.5 text-sm font-bold text-[#44544e] hover:bg-[#f7f9f8]">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void submit()} className="rounded-lg bg-[#a43229] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#8c2a22] disabled:opacity-50">
            {busy ? "Rejecting…" : "Reject application"}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function ReviewOnboardingApplicationPage() {
  const params = useParams<{ operatorId: string }>()
  const operatorId = params.operatorId
  const { admin } = useAdminSession()

  const [selected, setSelected] = useState<SectionKey>("company_information")
  const [tickingItem, setTickingItem] = useState<string | null>(null)

  // Per-section inline actions: at most one section can be "flagging" or "note editing" at a
  // time, tracked by key rather than a boolean so switching sections resets the other's state.
  const [flaggingKey, setFlaggingKey] = useState<SectionKey | null>(null)
  const [flagMessage, setFlagMessage] = useState("")
  const [noteEditingKey, setNoteEditingKey] = useState<SectionKey | null>(null)
  const [noteText, setNoteText] = useState("")
  const [sectionBusyKey, setSectionBusyKey] = useState<SectionKey | null>(null)
  const [sectionError, setSectionError] = useState("")
  const [removingDocumentId, setRemovingDocumentId] = useState<string | null>(null)

  const removeDocument = async (documentId: string) => {
    if (!window.confirm("Remove this document?")) return
    setRemovingDocumentId(documentId)
    try {
      const response = await fetch(`/api/admin/operator-onboarding/${operatorId}/evidence/${documentId}`, {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.message || "Unable to remove document")
      await snapshotQuery.refetch()
    } catch (err) {
      setSectionError(err instanceof Error ? err.message : "Unable to remove document")
    } finally {
      setRemovingDocumentId(null)
    }
  }

  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const [sendToPartnerOpen, setSendToPartnerOpen] = useState(false)
  const [approveOpen, setApproveOpen] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [editDraftOpen, setEditDraftOpen] = useState(false)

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
  const itemsLeft = (currentSection?.checklist || []).filter((item) => !item.checkedAt).length

  useEffect(() => {
    setFlaggingKey(null)
    setNoteEditingKey(null)
    setSectionError("")
  }, [selected])

  const companyName = (snapshotQuery.data?.draft?.companyName as string) || `Partner #${operatorId}`

  const approveSection = async (key: SectionKey) => {
    setSectionBusyKey(key)
    setSectionError("")
    try {
      const response = await fetch(`/api/admin/operator-onboarding/${operatorId}/sections/${key}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actor: `admin:${admin.id}`, decision: "approved" }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to approve this section")
      await sectionsQuery.refetch()
    } catch (err) {
      setSectionError(err instanceof Error ? err.message : "Unable to approve this section")
    } finally {
      setSectionBusyKey(null)
    }
  }

  const toggleChecklistItem = async (key: SectionKey, item: string, checked: boolean) => {
    setTickingItem(item)
    setSectionError("")
    try {
      const response = await fetch(`/api/admin/operator-onboarding/${operatorId}/sections/${key}/checklist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item, checked }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to save this check")
      await sectionsQuery.refetch()
    } catch (err) {
      setSectionError(err instanceof Error ? err.message : "Unable to save this check")
    } finally {
      setTickingItem(null)
    }
  }

  const openFlag = (key: SectionKey) => {
    const section = sectionsQuery.data?.sections.find((candidate) => candidate.sectionKey === key)
    setFlaggingKey(key)
    setFlagMessage(section?.messageToPartner || "")
    setNoteEditingKey(null)
    setSectionError("")
  }

  const submitFlag = async () => {
    if (!flaggingKey) return
    if (!flagMessage.trim()) {
      setSectionError("A message to the partner is required.")
      return
    }
    setSectionBusyKey(flaggingKey)
    setSectionError("")
    try {
      const response = await fetch(`/api/admin/operator-onboarding/${operatorId}/sections/${flaggingKey}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actor: `admin:${admin.id}`, decision: "needs_changes", message: flagMessage.trim() }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to flag this section")
      setFlaggingKey(null)
      await sectionsQuery.refetch()
    } catch (err) {
      setSectionError(err instanceof Error ? err.message : "Unable to flag this section")
    } finally {
      setSectionBusyKey(null)
    }
  }

  const openNote = (key: SectionKey) => {
    const section = sectionsQuery.data?.sections.find((candidate) => candidate.sectionKey === key)
    setNoteEditingKey(key)
    setNoteText(section?.internalNote || "")
    setFlaggingKey(null)
    setSectionError("")
  }

  const submitNote = async () => {
    if (!noteEditingKey) return
    setSectionBusyKey(noteEditingKey)
    setSectionError("")
    try {
      const response = await fetch(`/api/admin/operator-onboarding/${operatorId}/sections/${noteEditingKey}/note`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actor: `admin:${admin.id}`, note: noteText.trim() }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to save this note")
      setNoteEditingKey(null)
      await sectionsQuery.refetch()
    } catch (err) {
      setSectionError(err instanceof Error ? err.message : "Unable to save this note")
    } finally {
      setSectionBusyKey(null)
    }
  }

  const summary = sectionsQuery.data?.summary
  const allSections = sectionsQuery.data?.sections || []
  const flaggedSections = allSections.filter((section) => section.status === "needs_changes")
  const nonApprovedSections = allSections.filter((section) => section.status !== "approved")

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

  let primaryLabel = "Review all sections"
  let primaryTone: "amber" | "green" | "disabled" = "disabled"
  let primaryAction: (() => void) | null = null
  if (flaggedSections.length > 0) {
    primaryLabel = `Send to partner (${flaggedSections.length} flagged)`
    primaryTone = "amber"
    primaryAction = () => setSendToPartnerOpen(true)
  } else if (summary?.allApproved) {
    primaryLabel = "Approve application"
    primaryTone = "green"
    primaryAction = () => setApproveOpen(true)
  }

  const readOnly = Boolean(snapshotQuery.data?.readOnly)

  return (
    <main className="space-y-6 p-5 sm:p-8">
      {readOnly && (
        <div role="status" className="rounded-xl border border-[#d9dfdc] bg-white p-4 text-sm font-semibold text-[#49615b]">
          This application was {snapshotQuery.data?.status === "rejected" ? "rejected" : "approved"}, so it is shown for reference only. Nothing here can be changed.
          {" "}<Link href={`/dashboard/operators/${operatorId}`} className="font-bold text-[#0d7d5f] hover:underline">Back to the partner profile</Link>
        </div>
      )}
      <div>
        <Link href="/dashboard/operators/onboarding" className="text-sm font-semibold text-[#07845f] hover:underline">Partner onboarding / {companyName}</Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-brand text-3xl font-bold text-[#17201c]">Review application</h1>
          <div className="flex items-center gap-2">
            {summary && <span className="hidden text-sm font-semibold text-[#49615b] sm:inline">{summary.approved} of {summary.total} sections approved</span>}
            {!readOnly && <div className="relative">
              <button
                type="button"
                onClick={() => setMoreMenuOpen((value) => !value)}
                aria-label="More actions"
                className="inline-flex size-10 items-center justify-center rounded-lg border border-[#d9dfdc] bg-white text-[#44544e] hover:bg-[#f7f9f8]"
              >
                <MoreHorizontal className="size-4" />
              </button>
              {moreMenuOpen && (
                <div className="absolute right-0 z-20 mt-2 w-52 rounded-lg border border-[#dbe2de] bg-white p-1 shadow-lg" onMouseLeave={() => setMoreMenuOpen(false)}>
                  <button
                    type="button"
                    onClick={() => { setMoreMenuOpen(false); setRejectOpen(true) }}
                    className="block w-full rounded-md px-3 py-2 text-left text-sm font-semibold text-[#a43229] hover:bg-[#fff0ee]"
                  >
                    Reject application…
                  </button>
                </div>
              )}
            </div>}
            {!readOnly && <button
              type="button"
              disabled={!primaryAction}
              onClick={() => primaryAction?.()}
              title={primaryTone === "disabled" ? "Review all sections before you can send changes or approve" : undefined}
              className={`inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-bold ${
                primaryTone === "amber" ? "bg-[#f0b429] text-[#5c3d00] hover:bg-[#e0a51f]"
                : primaryTone === "green" ? "bg-[#07845f] text-white hover:bg-[#056b4d]"
                : "cursor-not-allowed bg-[#edf1ef] text-[#9aa39e]"
              }`}
            >
              {primaryLabel}
            </button>}
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[220px_minmax(0,1fr)_340px]">
        <aside className="space-y-2">
          <p className="px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#78817d]">Sections</p>
          {allSections.map((section) => {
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
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-brand text-lg font-bold text-[#17201c]">Submitted by partner</h3>
              {SECTION_DRAFT_FIELDS[selected].length > 0 && sectionsQuery.data?.applicationStatus === "under_review" && (
                <button type="button" onClick={() => setEditDraftOpen(true)} className="rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-bold text-[#32443d] hover:bg-[#edf3f0]">Edit</button>
              )}
            </div>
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
            <p className="mt-1 text-xs text-[#68716d]">
              {currentSection?.status === "approved"
                ? "Every item was checked before this section was approved."
                : "Tick every item before you can approve this section. Each tick is saved with your name and the time."}
            </p>
            <div className="mt-4 space-y-2.5">
              {(currentSection?.checklist || []).map((item) => (
                <label key={item.key} className="flex items-start gap-2.5 text-sm text-[#36443f]">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={Boolean(item.checkedAt)}
                    disabled={tickingItem !== null || currentSection?.status === "approved"}
                    onChange={(event) => void toggleChecklistItem(selected, item.key, event.target.checked)}
                  />
                  <span>
                    {item.label}
                    {item.checkedAt && (
                      <span className="block text-[11px] text-[#9aa39e]">
                        Checked by {item.checkedBy} · {formatReviewedAt(item.checkedAt)}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {selected === "documents" && (
            <div className="rounded-2xl border border-[#dbe2de] bg-white p-5">
              <h3 className="font-brand text-lg font-bold text-[#17201c]">Uploaded documents</h3>
              {sectionError && <p role="alert" className="mt-2 text-sm font-semibold text-[#a43229]">{sectionError}</p>}
              {!snapshotQuery.data?.documents.length ? (
                <p className="mt-3 text-sm text-[#68716d]">No documents uploaded yet.</p>
              ) : (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {snapshotQuery.data.documents.map((doc) => (
                    <div key={doc.id} className="space-y-2">
                      <DocumentPreview
                        src={`/api/admin/operator-onboarding/${operatorId}/evidence/${encodeURIComponent(doc.id)}/download`}
                        label={`${doc.type.replaceAll("_", " ")} — uploaded ${new Date(doc.uploadedAt).toLocaleDateString()}`}
                      />
                      {sectionsQuery.data?.applicationStatus === "under_review" && (
                        <button
                          type="button"
                          disabled={removingDocumentId === doc.id}
                          onClick={() => void removeDocument(doc.id)}
                          className="text-xs font-bold text-[#a43229] underline disabled:opacity-50"
                        >
                          {removingDocumentId === doc.id ? "Removing…" : "Remove"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {sectionsQuery.data?.applicationStatus === "under_review" && (
                <EditDocuments operatorId={operatorId} onChanged={() => void snapshotQuery.refetch()} />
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
                  <div className="rounded-lg border border-[#edf1ef] bg-[#f9fbfa] p-3"><dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Bank</dt><dd className="mt-1 text-sm font-semibold text-[#17201c]">{snapshotQuery.data.candidate.bankName || "(unknown bank)"} <span className="font-normal text-[#78817d]">· {snapshotQuery.data.candidate.bankCode}</span></dd></div>
                  <div className="rounded-lg border border-[#edf1ef] bg-[#f9fbfa] p-3"><dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Account number</dt><dd className="mt-1 text-sm font-semibold text-[#17201c]">{snapshotQuery.data.candidate.accountNumber}</dd></div>
                  <div className="rounded-lg border border-[#edf1ef] bg-[#f9fbfa] p-3 md:col-span-2"><dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Resolved account name</dt><dd className="mt-1 text-sm font-semibold text-[#17201c]">{snapshotQuery.data.candidate.accountName}</dd></div>
                </dl>
              )}
              {sectionsQuery.data?.applicationStatus === "under_review" && (
                <EditSettlementAccount operatorId={operatorId} onSaved={() => { void snapshotQuery.refetch(); void sectionsQuery.refetch() }} />
              )}
            </div>
          )}
        </section>

        <aside className="h-fit space-y-4 rounded-2xl border border-[#dbe2de] bg-white p-5">
          <fieldset disabled={readOnly} className="m-0 min-w-0 space-y-4 border-0 p-0">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-brand text-lg font-bold text-[#17201c]">{SECTION_LABELS[selected]}</h3>
            <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] ${sectionStatusTone(currentSection?.status || "pending")}`}>
              {sectionStatusLabel(currentSection?.status || "pending")}
            </span>
          </div>

          {sectionError && <p className="text-sm font-semibold text-[#a43229]">{sectionError}</p>}

          {flaggingKey === selected ? (
            <div className="space-y-3">
              {currentSection?.status === "approved" && (
                <p className="rounded-lg border border-[#f1e0a9] bg-[#fff6dc] px-3 py-2 text-xs font-semibold text-[#8a6500]">
                  This reverses the existing approval back to Needs changes.
                </p>
              )}
              <label className="block text-sm font-bold text-[#17201c]">
                Message to partner <span className="text-[#a43229]">(required)</span>
                <textarea
                  autoFocus
                  value={flagMessage}
                  onChange={(event) => setFlagMessage(event.target.value)}
                  rows={4}
                  placeholder="Explain what needs to change"
                  className="mt-2 block w-full rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm outline-none focus:border-[#0d7d5f]"
                />
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setFlaggingKey(null)} className="flex-1 rounded-lg border border-[#d9dfdc] bg-white px-3 py-2 text-sm font-bold text-[#44544e] hover:bg-[#f7f9f8]">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={sectionBusyKey === selected}
                  onClick={() => void submitFlag()}
                  className="flex-1 rounded-lg bg-[#a43229] px-3 py-2 text-sm font-bold text-white hover:bg-[#8c2a22] disabled:opacity-60"
                >
                  {sectionBusyKey === selected ? "Saving…" : "Flag section"}
                </button>
              </div>
            </div>
          ) : currentSection?.status === "approved" ? (
            <div className="space-y-2">
              <div className="rounded-lg border border-[#cfeee0] bg-[#eaf9f3] p-3 text-xs text-[#0c6b50]">
                <p className="font-bold uppercase tracking-[0.06em]">Approved</p>
                <p className="mt-1 text-[#0c6b50]">
                  {currentSection.reviewedBy ? `By ${currentSection.reviewedBy}` : "Approved"}
                  {currentSection.reviewedAt ? ` · ${formatReviewedAt(currentSection.reviewedAt)}` : ""}
                </p>
              </div>
              <button
                type="button"
                disabled={sectionBusyKey === selected}
                onClick={() => openFlag(selected)}
                className="text-xs font-bold text-[#68716d] hover:text-[#a43229] hover:underline disabled:opacity-60"
              >
                Reopen this section
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={sectionBusyKey === selected || !currentSection?.checklistComplete}
                  title={currentSection?.checklistComplete ? undefined : "Tick every verification item first"}
                  onClick={() => void approveSection(selected)}
                  className="rounded-lg border border-[#0d7d5f] bg-[#eaf9f3] px-3 py-2 text-sm font-bold text-[#0d7d5f] hover:bg-[#d7f3e6] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {sectionBusyKey === selected ? "Saving…" : "Approve section"}
                </button>
                <button
                  type="button"
                  disabled={sectionBusyKey === selected}
                  onClick={() => openFlag(selected)}
                  className="rounded-lg border border-[#d9dfdc] bg-white px-3 py-2 text-sm font-bold text-[#44544e] hover:bg-[#f7f9f8] disabled:opacity-60"
                >
                  Flag section
                </button>
              </div>
              {itemsLeft > 0 && (
                <p className="text-xs text-[#8a6500]">
                  {`${itemsLeft} verification ${itemsLeft === 1 ? "item" : "items"} left before you can approve.`}
                </p>
              )}
            </div>
          )}

          {currentSection?.status === "needs_changes" && currentSection.messageToPartner && flaggingKey !== selected && (
            <div className="rounded-lg border border-[#f4d0ca] bg-[#fff0ee] p-3 text-xs text-[#a43229]">
              <p className="font-bold uppercase tracking-[0.06em]">Message sent to partner</p>
              <p className="mt-1">{currentSection.messageToPartner}</p>
            </div>
          )}

          <div className="border-t border-[#edf1ef] pt-3">
            {noteEditingKey === selected ? (
              <div className="space-y-2">
                <textarea
                  autoFocus
                  value={noteText}
                  onChange={(event) => setNoteText(event.target.value)}
                  rows={3}
                  placeholder="Only admins see this"
                  className="block w-full rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm outline-none focus:border-[#0d7d5f]"
                />
                <div className="flex gap-2">
                  <button type="button" onClick={() => setNoteEditingKey(null)} className="rounded-lg border border-[#d9dfdc] bg-white px-3 py-1.5 text-xs font-bold text-[#44544e] hover:bg-[#f7f9f8]">
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={sectionBusyKey === selected}
                    onClick={() => void submitNote()}
                    className="rounded-lg bg-[#17201c] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#2a3530] disabled:opacity-60"
                  >
                    {sectionBusyKey === selected ? "Saving…" : "Save note"}
                  </button>
                </div>
              </div>
            ) : currentSection?.internalNote ? (
              <button type="button" onClick={() => openNote(selected)} className="w-full rounded-lg border border-dashed border-[#d9dfdc] bg-[#f9fbfa] p-3 text-left hover:bg-[#f2f5f3]">
                <span className="block text-[10px] font-bold uppercase tracking-[0.06em] text-[#9aa39e]">Internal note</span>
                <span className="mt-1 block text-xs text-[#49615b]">{currentSection.internalNote}</span>
              </button>
            ) : (
              <button type="button" onClick={() => openNote(selected)} className="text-xs font-bold text-[#68716d] hover:text-[#0d7d5f] hover:underline">
                + Add internal note
              </button>
            )}
          </div>
          </fieldset>
        </aside>
      </div>

      {sendToPartnerOpen && (
        <SendToPartnerModal
          operatorId={operatorId}
          adminId={admin.id}
          companyName={companyName}
          sections={nonApprovedSections}
          onClose={() => setSendToPartnerOpen(false)}
          onSuccess={async () => {
            setSendToPartnerOpen(false)
            await sectionsQuery.refetch()
          }}
        />
      )}

      {approveOpen && snapshotQuery.data && (
        <ApproveApplicationModal
          operatorId={operatorId}
          companyName={companyName}
          snapshot={snapshotQuery.data}
          onClose={() => setApproveOpen(false)}
          onSuccess={() => { window.location.href = "/dashboard/operators/onboarding" }}
        />
      )}

      {rejectOpen && snapshotQuery.data && (
        <RejectApplicationModal
          operatorId={operatorId}
          companyName={companyName}
          version={snapshotQuery.data.version}
          onClose={() => setRejectOpen(false)}
          onSuccess={() => { window.location.href = "/dashboard/operators/onboarding" }}
        />
      )}

      {editDraftOpen && snapshotQuery.data && (
        <EditDraftFieldsModal
          operatorId={operatorId}
          sectionLabel={SECTION_LABELS[selected]}
          fieldKeys={SECTION_DRAFT_FIELDS[selected]}
          draft={snapshotQuery.data.draft}
          version={snapshotQuery.data.version}
          onClose={() => setEditDraftOpen(false)}
          onSuccess={() => { setEditDraftOpen(false); void snapshotQuery.refetch(); void sectionsQuery.refetch() }}
        />
      )}
    </main>
  )
}
