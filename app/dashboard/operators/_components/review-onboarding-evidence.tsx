"use client"

import { useEffect, useState } from "react"

type Document = { id: string; type: string; uploadedAt: string }

export function ReviewOnboardingEvidence({ operatorId }: { operatorId: string }) {
  const [documents, setDocuments] = useState<Document[]>([])
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const url = `/api/admin/operator-onboarding/${encodeURIComponent(operatorId)}/evidence`
  useEffect(() => {
    let active = true
    fetch(url, { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("Onboarding evidence is unavailable for this application or your permissions.")
      const result = await response.json()
      if (active) setDocuments(result)
    }).catch((err) => { if (active) setError(err instanceof Error ? err.message : "Unable to load evidence") })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [url])

  return <div className="mt-8 rounded-2xl border border-[#edf1ef] bg-[#fafcfa] p-5">
    <h4 className="font-brand text-lg font-bold text-[#17201c]">Private onboarding documents</h4>
    <p className="mt-2 text-sm text-[#68716d]">Uploaded files are not proof of approval. Review decisions are not yet available here.</p>
    {loading && <p className="mt-3 text-sm">Loading documents...</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {!loading && !error && documents.length === 0 && <p className="mt-3 text-sm">No private onboarding documents found.</p>}
    <ul className="mt-3 space-y-2 text-sm">{documents.map((doc) =>
      <li key={doc.id}><a href={`${url}/${doc.id}/download`} className="font-semibold text-[#0d7d5f] underline">
        {doc.type.replaceAll("_", " ")} — uploaded {new Date(doc.uploadedAt).toLocaleDateString()}
      </a></li>)}</ul>
  </div>
}
