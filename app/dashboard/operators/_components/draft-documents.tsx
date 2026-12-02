"use client"

import { useEffect, useState } from "react"
import { FilePicker, SearchableSelect } from "@/components/admin/onboarding-controls"
import { documentTypes } from "@/components/admin/onboarding-options"

type Document = { id: string; type: string; uploadedAt: string }

export function DraftDocuments({ draftId, licenceRelationship = "", principalName = "" }: {
  draftId: string; licenceRelationship?: string; principalName?: string;
}) {
  const [documents, setDocuments] = useState<Document[]>([])
  const [type, setType] = useState("cac")
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [fileInputKey, setFileInputKey] = useState(0)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const base = `/api/admin/operator-onboarding-drafts/${encodeURIComponent(draftId)}/documents`

  useEffect(() => {
    let active = true
    fetch(base, { cache: "no-store" }).then(async (response) => {
      const result = await response.json()
      if (!response.ok) throw new Error(result?.message || "Unable to load documents")
      if (active) setDocuments(result)
    }).catch((err) => { if (active) setError(err instanceof Error ? err.message : "Unable to load documents") })
    return () => { active = false }
  }, [base])

  const upload = async () => {
    if (!file) return setError("Choose a document first.")
    setLoading(true); setError(""); setNotice("")
    const body = new FormData()
    body.append("type", type)
    body.append("file", file)
    try {
      const response = await fetch(base, { method: "POST", body })
      const result = await response.json()
      if (!response.ok) throw new Error(result?.message || "Unable to upload document")
      setDocuments((current) => [...current, result])
      setFile(null)
      setFileInputKey((value) => value + 1)
      setNotice("Document uploaded and saved securely to the draft.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to upload document")
    } finally { setLoading(false) }
  }

  const remove = async (id: string) => {
    if (!window.confirm("Remove this document from the draft?")) return
    setLoading(true); setError(""); setNotice("")
    try {
      const response = await fetch(`${base}/${id}`, { method: "DELETE" })
      const result = await response.json()
      if (!response.ok) throw new Error(result?.message || "Unable to remove document")
      setDocuments((current) => current.filter((doc) => doc.id !== id))
      setNotice("Document removed from the current draft.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove document")
    } finally { setLoading(false) }
  }

  return (
    <section className="space-y-4 rounded-xl border border-[#dbe2de] bg-white p-5 sm:p-6">
      <h2 className="text-xl font-bold">Supporting documents</h2>
      <p className="text-sm text-gray-600">Choose the document type, select a file, then click Upload document. Repeat for each document. Saving files does not submit or approve the application.</p>
      {licenceRelationship && <div className="space-y-2 rounded-xl border border-[#dbe2de] bg-[#f8faf9] p-4 text-sm">
        <h3 className="font-semibold">What to upload</h3>
        <p><strong>Business registration (CAC / CR):</strong> The applicant's own CAC certificate.</p>
        <p><strong>Licence (optional):</strong> {licenceRelationship === "affiliate" ?
          `A licence or approval document for ${principalName || "the licensed partner"}, if available with permission to share. The applicant does not need to obtain the principal's certificate.` :
          "The company's NAHCON licence or approval document, if available."}</p>
        {licenceRelationship === "affiliate" && <p><strong>Other (optional):</strong> A partnership letter or agreement, if available.</p>}
        <p>Independently verify the licence number, expiry date, services covered and any affiliation before approval.</p>
      </div>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
      <SearchableSelect label="Document type" value={type} onChange={setType} options={documentTypes} disabled={loading} />
      <FilePicker key={fileInputKey} file={file} onChange={setFile} disabled={loading} />
      <button type="button" disabled={loading || !file} onClick={() => void upload()} className="rounded-lg bg-[#07845f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Upload document</button>
      <ul className="space-y-2 text-sm">{documents.map((doc) => (
        <li key={doc.id}><a className="text-[#07845f] underline" href={`${base}/${doc.id}/download`}>{documentTypes.find((option) => option.value === doc.type)?.label || doc.type.replaceAll("_", " ")} — saved {new Date(doc.uploadedAt).toLocaleDateString()}</a>{" "}
          <button type="button" disabled={loading} className="underline" onClick={() => void remove(doc.id)}>Remove</button></li>
      ))}</ul>
    </section>
  )
}
