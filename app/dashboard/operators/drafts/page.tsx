"use client"

import Link from "next/link"
import { useEffect, useState } from "react"

type DraftItem = { id: string; status: string; companyName: string | null; email: string | null; updatedAt: string }

export default function PartnerDraftsPage() {
  const [items, setItems] = useState<DraftItem[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [history, setHistory] = useState<Array<string | null>>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    setLoading(true)
    setError("")
    const query = cursor ? `?${new URLSearchParams({ cursor })}` : ""
    fetch(`/api/admin/operator-onboarding-drafts${query}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json()
        if (!response.ok) throw new Error(result?.message || "Unable to load drafts")
        if (active) { setItems(result.items); setNextCursor(result.nextCursor) }
      })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Unable to load drafts") })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [cursor])

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-5 sm:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><Link href="/dashboard/operators" className="text-sm text-[#07845f]">Back to partners</Link><h1 className="mt-2 text-3xl font-bold">Partner drafts</h1><p className="mt-2 text-sm text-gray-600">Pending drafts are not submitted and do not create an operator account.</p></div>
        <Link href="/dashboard/operators/create" className="rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white">New draft</Link>
      </header>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-700">{error}</p>}
      {loading ? <p>Loading drafts…</p> : !error && items.length === 0 ? <p>No drafts found.</p> : (
        <div className="space-y-3">{items.map((item) => (
          <Link key={item.id} href={`/dashboard/operators/drafts/${item.id}`} className="block rounded-xl border border-[#dbe2de] bg-white p-4 hover:bg-[#edf3f0]">
            <div className="font-bold">{item.companyName || "Unnamed draft"}</div>
            <div className="mt-1 text-sm text-gray-600">{item.email || "No email yet"} · Pending · Updated {new Date(item.updatedAt).toLocaleDateString()}</div>
          </Link>
        ))}</div>
      )}
      <div className="flex gap-3">
        <button type="button" disabled={loading || history.length === 0} onClick={() => { setCursor(history[history.length - 1]); setHistory(history.slice(0, -1)) }} className="rounded border px-3 py-2 disabled:opacity-40">Previous</button>
        <button type="button" disabled={loading || !nextCursor} onClick={() => { setHistory([...history, cursor]); setCursor(nextCursor) }} className="rounded border px-3 py-2 disabled:opacity-40">Next</button>
      </div>
    </main>
  )
}
