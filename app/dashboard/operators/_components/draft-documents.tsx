"use client"

import { useEffect, useState } from "react"

type Document = { id: string; type: string; uploadedAt: string }

export function DraftDocuments({ draftId }: { draftId: string }) {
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
      setNotice("Document saved privately; it has not been reviewed.")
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
      <p className="text-sm text-gray-600">These files are private and are not automatically approved. PDF, JPEG or PNG; maximum 5 MB each.</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
      <label className="block text-sm">Document type
        <select value={type} onChange={(event) => setType(event.target.value)} className="ml-2 rounded border p-2">
          <option value="cac">Business registration (CAC / CR)</option><option value="license">Licence</option>
          <option value="insurance">Insurance</option><option value="id_card">Identity document</option><option value="other">Other</option>
        </select>
      </label>
      <input key={fileInputKey} type="file" aria-label="Supporting document" accept=".pdf,image/jpeg,image/png" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
      <button type="button" disabled={loading} onClick={() => void upload()} className="rounded border px-3 py-2 text-sm disabled:opacity-50">Upload document</button>
      <ul className="space-y-2 text-sm">{documents.map((doc) => (
        <li key={doc.id}><a className="text-[#07845f] underline" href={`${base}/${doc.id}/download`}>{doc.type.replaceAll("_", " ")} — saved {new Date(doc.uploadedAt).toLocaleDateString()}</a>{" "}
          <button type="button" disabled={loading} className="underline" onClick={() => void remove(doc.id)}>Remove</button></li>
      ))}</ul>
    </section>
  )
}
