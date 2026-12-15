"use client"

import { useState } from "react"
import { FilePicker, SearchableSelect } from "@/components/admin/onboarding-controls"
import { documentTypes } from "@/components/admin/onboarding-options"

type Document = { id: string; type: string; uploadedAt: string }

/**
 * Lets an admin add (or remove) onboarding documents for an operator whose application is
 * under review - e.g. a CAC certificate the operator didn't have at submission time and sent
 * in afterwards by WhatsApp or email. Mirrors draft-documents.tsx's upload flow, pointed at the
 * operator-scoped review evidence endpoint instead of the draft-scoped one.
 */
export function EditDocuments({ operatorId, onChanged }: { operatorId: string; onChanged: () => void }) {
  const [type, setType] = useState("cac")
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [fileInputKey, setFileInputKey] = useState(0)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const base = `/api/admin/operator-onboarding/${encodeURIComponent(operatorId)}/evidence`

  const upload = async () => {
    if (!file) return setError("Choose a document first.")
    setLoading(true); setError(""); setNotice("")
    const body = new FormData()
    body.append("type", type)
    body.append("file", file)
    try {
      const response = await fetch(base, { method: "POST", body })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.message || "Unable to upload document")
      setFile(null)
      setFileInputKey((value) => value + 1)
      setNotice("Document uploaded and saved securely.")
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to upload document")
    } finally { setLoading(false) }
  }

  const remove = async (id: string) => {
    if (!window.confirm("Remove this document?")) return
    setLoading(true); setError(""); setNotice("")
    try {
      const response = await fetch(`${base}/${id}`, {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.message || "Unable to remove document")
      setNotice("Document removed.")
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove document")
    } finally { setLoading(false) }
  }

  return (
    <div className="mt-4 rounded-xl border border-dashed border-[#cbd5d0] bg-[#f9fbfa] p-4">
      <h4 className="text-sm font-bold text-[#17201c]">Add or remove a document</h4>
      <p className="mt-1 text-xs text-[#68716d]">Use this if the operator sent a document (e.g. a CAC certificate they didn&apos;t have at submission) by WhatsApp or email. To replace one, remove the old copy above first.</p>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-2 text-sm text-green-700">{notice}</p>}
      <div className="mt-3 space-y-3">
        <SearchableSelect label="Document type" value={type} onChange={setType} options={documentTypes} disabled={loading} />
        <FilePicker key={fileInputKey} file={file} onChange={setFile} disabled={loading} />
        <button type="button" disabled={loading || !file} onClick={() => void upload()} className="rounded-lg bg-[#07845f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Upload document</button>
      </div>
    </div>
  )
}

export { type Document as OnboardingDocument }
